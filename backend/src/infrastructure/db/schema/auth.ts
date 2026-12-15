/**
 * Better Auth core tables. Property names are Better Auth's field names (the
 * Drizzle adapter reads them), columns are snake_case via `casing`. The adapter
 * is pointed at these tables by explicit model mapping in modules/auth/auth.ts.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, timestamptz, updatedAt } from "./columns";
import { userRole, userStatus } from "./enums";

export const users = pgTable(
  "users",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    email: text().notNull().unique(),
    emailVerified: boolean().notNull().default(false),
    image: text(),
    /** Authorization role. Never writable through public input. */
    role: userRole().notNull().default("CLIENT"),
    status: userStatus().notNull().default("active"),
    disabledAt: timestamptz(),
    /** Set when an account deletion is processed; rows are anonymised, not removed. */
    deletedAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      "users_disabled_consistency",
      sql`(${t.status} = 'disabled') = (${t.disabledAt} is not null)`,
    ),
    // Case-insensitive uniqueness regardless of how the email was normalised.
    uniqueIndex("users_email_lower_key").on(sql`lower(${t.email})`),
    // Admin user listing: newest first, keyset-paginated.
    index("users_created_at_idx").on(t.createdAt.desc(), t.id.desc()),
    // Disabled accounts are rare; this keeps "list disabled" cheap.
    index("users_disabled_idx")
      .on(t.disabledAt)
      .where(sql`${t.status} = 'disabled'`),
  ],
);

/** Revoking a session means deleting its row (or all rows of a user). */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid().primaryKey().defaultRandom(),
    expiresAt: timestamptz().notNull(),
    token: text().notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text(),
    userAgent: text(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [
    // Revoke-all-for-user and per-user session listing.
    index("sessions_user_id_idx").on(t.userId),
    // Expired-session cleanup.
    index("sessions_expires_at_idx").on(t.expiresAt),
  ],
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamptz(),
    refreshTokenExpiresAt: timestamptz(),
    scope: text(),
    /** Password hash (never plaintext) for the credential provider. */
    password: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("accounts_provider_account_key").on(t.providerId, t.accountId),
    index("accounts_user_id_idx").on(t.userId),
  ],
);

export const verifications = pgTable(
  "verifications",
  {
    id: uuid().primaryKey().defaultRandom(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamptz().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

/** Used by Better Auth's database-backed rate limiter (shared across instances). */
export const rateLimits = pgTable(
  "rate_limits",
  {
    id: uuid().primaryKey().defaultRandom(),
    key: text().notNull().unique(),
    count: integer().notNull(),
    lastRequest: bigint({ mode: "number" }).notNull(),
  },
  (t) => [index("rate_limits_cleanup_idx").on(t.lastRequest, t.id)],
);
