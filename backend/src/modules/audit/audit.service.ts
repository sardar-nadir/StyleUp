import "server-only";

import { getDb } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";
import { getLogger } from "@/infrastructure/logging/logger";

import type { Role } from "@/modules/auth/roles";

/** `noun.verb`, matching the `audit_logs_action_format` check. */
export type AuditAction =
  | "account.registered"
  | "account.onboarded"
  | "account.disabled"
  | "account.reactivated"
  | "admin.users_listed"
  | "admin.user_viewed"
  | "admin.contact_listed"
  | "admin.notification_sent"
  | "auth.signed_in"
  | "auth.email_verified"
  | "auth.password_changed"
  | "auth.password_reset"
  | "session.revoked"
  | "professional_world.joined"
  | "professional_world.left"
  | "professional_location.created"
  | "professional_location.updated"
  | "professional_location.deactivated"
  | "professional_service.created"
  | "professional_service.updated"
  | "professional_service.activated"
  | "professional_service.deactivated"
  | "working_hours.replaced"
  | "availability_exception.created"
  | "availability_exception.updated"
  | "availability_exception.deleted"
  | "media.authorized"
  | "media.verified"
  | "media.rejected"
  | "media.deleted"
  | "media.expired"
  | "look.created"
  | "look.updated"
  | "look.published"
  | "look.unpublished"
  | "look.archived"
  | "booking.created"
  | "booking.status_changed"
  | "booking.expired";

export interface AuditEvent {
  action: AuditAction;
  actorUserId?: string | null;
  actorRole?: Role | null;
  resourceType:
    | "user"
    | "session"
    | "contact_message"
    | "notification"
    | "professional_world"
    | "professional_location"
    | "professional_service"
    | "working_hours"
    | "availability_exception"
    | "media_asset"
    | "look"
    | "booking";
  resourceId?: string | null;
  requestId?: string | null;
  /** Small, non-sensitive facts only. Never tokens, passwords, emails or bodies. */
  metadata?: Record<string, string | number | boolean | null>;
}

function row(event: AuditEvent) {
  return {
    action: event.action,
    actorUserId: event.actorUserId ?? null,
    actorRole: event.actorRole ?? null,
    resourceType: event.resourceType,
    resourceId: event.resourceId ?? null,
    requestId: event.requestId ?? null,
    metadata: event.metadata ?? {},
  };
}

/**
 * For critical operations: pass the transaction so the audit row commits or
 * rolls back with the change itself. A failure here fails the operation.
 */
export async function recordAudit(
  executor: DbExecutor,
  event: AuditEvent,
): Promise<void> {
  await executor.insert(auditLogs).values(row(event));
}

/**
 * For observational events (sign-in): a failed write is logged, never thrown, so
 * an audit outage cannot lock users out. Do not use for state changes.
 */
export async function recordAuditBestEffort(event: AuditEvent): Promise<void> {
  try {
    await getDb().insert(auditLogs).values(row(event));
  } catch (err) {
    getLogger().error({ err, action: event.action }, "audit write failed");
  }
}
