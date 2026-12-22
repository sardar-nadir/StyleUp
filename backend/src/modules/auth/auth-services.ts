import type { AuditEvent } from "@/modules/audit/audit.service";
import type { EmailMessage } from "@/infrastructure/email/types";

import type { IdentitySubject } from "@/modules/users/users.service";

/**
 * Everything the auth configuration needs from the rest of the application,
 * injected so the configuration can run against fakes in unit tests and against
 * the real implementations in production (see createAuth in auth.ts).
 */
export interface AuthServices {
  isActive(userId: string): Promise<boolean>;
  /** Must not throw provider details; failures are logged by the implementation. */
  sendEmail(message: EmailMessage): Promise<void>;
  /** Creates the GlowID and role profile. Idempotent; may throw (it is repaired later). */
  provisionIdentity(subject: IdentitySubject): Promise<unknown>;
  /** Claims a requested handle in the active registration transaction. */
  claimRegistration(userId: string, glowId: string): Promise<boolean>;
  /** Best effort: never throws. */
  audit(event: AuditEvent): Promise<void>;
  log(
    level: "info" | "warn" | "error",
    message: string,
    fields?: Record<string, unknown>,
  ): void;
}
