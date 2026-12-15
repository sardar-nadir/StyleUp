import { sql } from "drizzle-orm";
import { check, index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { users } from "./auth";
import { createdAt } from "./columns";
import { userRole } from "./enums";

/**
 * Append-only record of sensitive actions (e.g. `user.disable`). A trigger in
 * the custom migration rejects UPDATE, DELETE and TRUNCATE.
 *
 * `metadata` is for small, non-sensitive context only (a reason code, the
 * previous status). Never store passwords, tokens, session secrets or personal
 * data in it.
 */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Null for system-initiated actions. */
    actorUserId: uuid().references(() => users.id, { onDelete: "restrict" }),
    /** The actor's role at the time, as later role changes must not rewrite history. */
    actorRole: userRole(),
    /** Dotted verb, e.g. `user.disable`. */
    action: text().notNull(),
    resourceType: text().notNull(),
    /** Text, not uuid: resources may use other identifier types. */
    resourceId: text(),
    requestId: text(),
    metadata: jsonb()
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "audit_logs_action_format",
      sql`${t.action} ~ '^[a-z_]+(\\.[a-z_]+)+$'`,
    ),
    check(
      "audit_logs_metadata_object",
      sql`jsonb_typeof(${t.metadata}) = 'object'`,
    ),
    // Global timeline, newest first.
    index("audit_logs_created_idx").on(t.createdAt.desc(), t.id.desc()),
    // "What did this admin do?"
    index("audit_logs_actor_idx").on(t.actorUserId, t.createdAt.desc()),
    // "What happened to this resource?"
    index("audit_logs_resource_idx").on(
      t.resourceType,
      t.resourceId,
      t.createdAt.desc(),
    ),
  ],
);
