import "server-only";

import { UnauthorizedError } from "@/shared/errors";

import { getAuth } from "./auth";
import {
  assertPermission,
  assertRole,
  assertVerified,
  type AuthUser,
} from "./authorization";
import type { Permission } from "./permissions";
import { isRole, type Role } from "./roles";

/**
 * Optional authentication: the verified session's user, or null for a guest.
 * Reads the session from the database on every call (no cookie cache), so a
 * revoked session or a disabled account stops working immediately. Fails closed
 * on an unrecognised role.
 */
export async function getSessionUser(
  headers: Headers,
): Promise<AuthUser | null> {
  const session = await getAuth().api.getSession({ headers });
  const role: unknown = session?.user.role;
  if (!session || !isRole(role) || session.user.status !== "active") {
    return null;
  }
  return {
    id: session.user.id,
    role,
    emailVerified: session.user.emailVerified === true,
  };
}

/** Required authentication (401 for guests). */
export async function requireUser(headers: Headers): Promise<AuthUser> {
  const user = await getSessionUser(headers);
  if (!user) throw new UnauthorizedError();
  return user;
}

/** Authenticated and email confirmed (403 EMAIL_NOT_VERIFIED otherwise). */
export async function requireVerifiedUser(headers: Headers): Promise<AuthUser> {
  const user = await requireUser(headers);
  assertVerified(user);
  return user;
}

export async function requireRole(
  headers: Headers,
  ...allowed: Role[]
): Promise<AuthUser> {
  const user = await requireUser(headers);
  assertRole(user, ...allowed);
  return user;
}

/**
 * Required permission (see permissions.ts). Pass `{ verified: true }` for
 * features that need a confirmed email.
 */
export async function requirePermission(
  headers: Headers,
  permission: Permission,
  { verified = false }: { verified?: boolean } = {},
): Promise<AuthUser> {
  const user = await requireUser(headers);
  assertPermission(user, permission);
  if (verified) assertVerified(user);
  return user;
}
