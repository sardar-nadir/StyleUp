import "server-only";

import { emailVerificationRequiredFor } from "@/modules/auth/email-verification-policy";

import { getDb } from "@/infrastructure/db/client";
import type { DbExecutor } from "@/infrastructure/db/types";
import { getLogger } from "@/infrastructure/logging/logger";
import {
  AlreadyOnboardedError,
  ForbiddenError,
  OnboardingRequiredError,
  UnauthorizedError,
} from "@/shared/errors";

import { recordAudit } from "@/modules/audit/audit.service";
import { isPublicRole, type PublicRole } from "@/modules/auth/roles";
import type { AuthUser } from "@/modules/auth/authorization";
import { ensureClientProfile } from "@/modules/clients/clients.service";
import { findClientProfile } from "@/modules/clients/clients.repository";
import { claimGlowId, ensureGlowId } from "@/modules/glow-id/glow-id.service";
import { findGlowIdByUserId } from "@/modules/glow-id/glow-id.repository";
import { findProfessionalProfile } from "@/modules/professionals/professionals.repository";
import { ensureProfessionalProfile } from "@/modules/professionals/professionals.service";
import { publicProfileUrl } from "@/server/urls";

import type { UserMeDto } from "./users.dto";
import {
  findAccount,
  hasCredentialAccount,
  lockUser,
  setPublicRole,
  updateName,
} from "./users.repository";

export interface IdentitySubject {
  id: string;
  name: string;
  role: string;
}

/**
 * Creates the GlowID and the role's profile in ONE transaction, so a user never
 * has half an identity. Idempotent: calling it again changes nothing, and
 * concurrent calls converge on the same rows (every insert is
 * ON CONFLICT DO NOTHING behind a unique index).
 */
export async function provisionIdentity(
  subject: IdentitySubject,
): Promise<{ glowId: string } | null> {
  if (!isPublicRole(subject.role)) return null; // ADMIN has no public identity
  return getDb().transaction(async (tx) => {
    const glowId = await ensureGlowId(tx, subject.id);
    await ensureRoleProfile(tx, subject, glowId);
    return { glowId };
  });
}

async function ensureRoleProfile(
  db: DbExecutor,
  subject: IdentitySubject,
  glowId: string,
) {
  if (subject.role === "CLIENT") {
    await ensureClientProfile(db, subject);
  } else {
    await ensureProfessionalProfile(db, subject, glowId);
  }
}

/** Claim the selected public id inside the transaction creating the credential. */
export async function provisionRegisteredIdentity(
  db: DbExecutor,
  userId: string,
  glowId: string,
) {
  const subject = await findAccount(db, userId);
  if (!subject || !isPublicRole(subject.role)) throw new ForbiddenError();
  if (!(await claimGlowId(db, userId, glowId))) return false;
  await ensureRoleProfile(db, subject, glowId);
  return true;
}

type IdentityState =
  | { state: "ready"; glowId: string }
  | { state: "not_applicable" }
  | { state: "onboarding_required" };

/**
 * Where an account stands. Registered accounts whose provisioning was
 * interrupted (a crash between creating the user and the identity) are repaired
 * here, on first use. Social sign-ins are never auto-completed: the person must
 * choose their account type, so no role is assumed on their behalf.
 */
export async function getIdentityState(account: {
  id: string;
  name: string;
  role: string;
}): Promise<IdentityState> {
  if (!isPublicRole(account.role)) return { state: "not_applicable" };
  const db = getDb();
  const read = async () => {
    const glowId = await findGlowIdByUserId(db, account.id);
    const profile =
      account.role === "CLIENT"
        ? await findClientProfile(db, account.id)
        : await findProfessionalProfile(db, account.id);
    return glowId && profile ? glowId : null;
  };

  const ready = await read();
  if (ready) return { state: "ready", glowId: ready };

  if (await hasCredentialAccount(db, account.id)) {
    getLogger().warn({ userId: account.id }, "repairing incomplete identity");
    const created = await provisionIdentity(account);
    if (created) return { state: "ready", glowId: created.glowId };
  }
  return { state: "onboarding_required" };
}

/** Guards Client/Professional features: the account must have a complete identity. */
export async function requireIdentity(
  user: AuthUser,
): Promise<{ glowId: string }> {
  const account = await findAccount(getDb(), user.id);
  if (!account) throw new UnauthorizedError();
  const state = await getIdentityState(account);
  if (state.state !== "ready") throw new OnboardingRequiredError();
  return { glowId: state.glowId };
}

export async function getMe(user: AuthUser): Promise<UserMeDto> {
  const account = await findAccount(getDb(), user.id);
  if (!account || account.status !== "active") throw new UnauthorizedError();
  const state = await getIdentityState(account);
  const glowId = state.state === "ready" ? state.glowId : null;
  return {
    name: account.name,
    email: account.email,
    emailVerified: account.emailVerified,
    emailVerificationRequired: emailVerificationRequiredFor(account.role),
    role: account.role,
    status: "active",
    createdAt: account.createdAt.toISOString(),
    glowId,
    shareUrl: glowId ? publicProfileUrl(glowId) : null,
    onboarding: { accountTypeRequired: state.state === "onboarding_required" },
  };
}

export async function updateMe(user: AuthUser, input: { name: string }) {
  await updateName(getDb(), user.id, input.name);
  return getMe(user);
}

/**
 * One-time account type selection for a social sign-in. NOT a role-change
 * endpoint: it refuses anyone who already has an identity, anyone who registered
 * with a password (they chose at registration), and ADMIN. Only CLIENT and
 * PROFESSIONAL can be chosen (validated by the schema and re-checked here).
 */
export async function completeOnboarding(
  user: AuthUser,
  accountType: PublicRole,
): Promise<UserMeDto> {
  if (!isPublicRole(accountType)) throw new ForbiddenError();
  await getDb().transaction(async (tx) => {
    const locked = await lockUser(tx, user.id);
    if (!locked || locked.status !== "active") throw new UnauthorizedError();
    if (!isPublicRole(locked.role)) throw new ForbiddenError();
    if (
      (await findGlowIdByUserId(tx, user.id)) ||
      (await hasCredentialAccount(tx, user.id))
    ) {
      throw new AlreadyOnboardedError();
    }

    await setPublicRole(tx, user.id, accountType);
    const subject = { id: user.id, name: locked.name, role: accountType };
    const glowId = await ensureGlowId(tx, user.id);
    await ensureRoleProfile(tx, subject, glowId);
    await recordAudit(tx, {
      action: "account.onboarded",
      actorUserId: user.id,
      actorRole: accountType,
      resourceType: "user",
      resourceId: user.id,
      metadata: { accountType },
    });
  });
  return getMe({ ...user, role: accountType });
}
