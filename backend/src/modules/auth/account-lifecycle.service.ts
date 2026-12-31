import "server-only";

import { and, eq, isNull, ne } from "drizzle-orm";

import { getDb } from "@/infrastructure/db/client";
import { sessions, users } from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";
import { ConflictError, NotFoundError } from "@/shared/errors";

import { recordAudit } from "@/modules/audit/audit.service";

import { assertPermission, type AuthUser } from "./authorization";

/** Deletes every session of a user. Returns how many were removed. */
export async function revokeAllSessions(
  db: DbExecutor,
  userId: string,
): Promise<number> {
  const removed = await db
    .delete(sessions)
    .where(eq(sessions.userId, userId))
    .returning({ id: sessions.id });
  return removed.length;
}

/**
 * Disables an account. In one transaction it marks the account disabled,
 * deletes all its sessions and writes the audit row, so a failure leaves nothing
 * half done. History (bookings, GlowID, media, audit) is untouched: accounts are
 * disabled, never deleted.
 *
 * Disabled accounts cannot start sessions (the session.create hook), and
 * `getSessionUser` rejects any session that somehow outlives this call.
 */
export async function disableAccount({
  actor,
  targetUserId,
  reason,
  requestId,
}: {
  actor: AuthUser;
  targetUserId: string;
  reason?: string;
  requestId?: string;
}): Promise<{ sessionsRevoked: number; alreadyDisabled: boolean }> {
  assertPermission(actor, "admin.users.disable");
  if (actor.id === targetUserId.toLowerCase()) {
    throw new ConflictError("You cannot disable your own account");
  }

  return getDb().transaction(async (tx) => {
    const [target] = await tx
      .select({ id: users.id, status: users.status, role: users.role })
      .from(users)
      .where(eq(users.id, targetUserId))
      .for("update")
      .limit(1);
    if (!target) throw new NotFoundError();
    if (target.role === "ADMIN") {
      throw new ConflictError("Administrator accounts cannot be disabled here");
    }

    if (target.status === "disabled") {
      // Idempotent, but still make sure no session survives.
      const sessionsRevoked = await revokeAllSessions(tx, targetUserId);
      return { sessionsRevoked, alreadyDisabled: true };
    }

    await tx
      .update(users)
      .set({ status: "disabled", disabledAt: new Date() })
      .where(eq(users.id, targetUserId));
    const sessionsRevoked = await revokeAllSessions(tx, targetUserId);
    await recordAudit(tx, {
      action: "account.disabled",
      actorUserId: actor.id,
      actorRole: actor.role,
      resourceType: "user",
      resourceId: targetUserId,
      requestId,
      metadata: {
        targetRole: target.role,
        sessionsRevoked,
        hasReason: Boolean(reason),
      },
    });
    return { sessionsRevoked, alreadyDisabled: false };
  });
}

export async function reactivateAccount({
  actor,
  targetUserId,
  requestId,
}: {
  actor: AuthUser;
  targetUserId: string;
  requestId?: string;
}): Promise<{ changed: boolean }> {
  assertPermission(actor, "admin.users.disable");
  return getDb().transaction(async (tx) => {
    const updated = await tx
      .update(users)
      .set({ status: "active", disabledAt: null })
      .where(
        and(
          eq(users.id, targetUserId),
          eq(users.status, "disabled"),
          ne(users.role, "ADMIN"),
          isNull(users.deletedAt),
        ),
      )
      .returning({ id: users.id });
    if (updated.length === 0) {
      const [target] = await tx
        .select({ role: users.role, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, targetUserId))
        .limit(1);
      if (!target || target.deletedAt) throw new NotFoundError();
      if (target.role === "ADMIN") {
        throw new ConflictError(
          "Administrator accounts cannot be reactivated here",
        );
      }
      return { changed: false };
    }
    await revokeAllSessions(tx, targetUserId);
    await recordAudit(tx, {
      action: "account.reactivated",
      actorUserId: actor.id,
      actorRole: actor.role,
      resourceType: "user",
      resourceId: targetUserId,
      requestId,
    });
    return { changed: true };
  });
}
