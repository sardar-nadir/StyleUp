/**
 * Metadata for files stored in Cloudflare R2. Binaries never enter PostgreSQL.
 * Uploads start `pending` and private; only a verified asset may be served.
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
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth";
import { createdAt, timestamptz, updatedAt } from "./columns";
import { mediaKind, mediaStatus, mediaVisibility } from "./enums";

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    kind: mediaKind().notNull().default("image"),
    status: mediaStatus().notNull().default("pending"),
    /** Private by default; private appointment references never become public. */
    visibility: mediaVisibility().notNull().default("private"),
    /** Server-generated object key. User filenames are never used. */
    storageKey: text().notNull().unique(),
    mimeType: text().notNull(),
    sizeBytes: bigint({ mode: "number" }).notNull(),
    width: integer(),
    height: integer(),
    checksumSha256: text(),
    rejectionReason: text(),
    verifiedAt: timestamptz(),
    deletedAt: timestamptz(),
    /** Null denotes a legacy asset that predates the managed upload pipeline. */
    purpose: text(),
    uploadExpiresAt: timestamptz(),
    cleanupAfter: timestamptz(),
    stagingBytes: integer().notNull().default(0),
    reservedBytes: bigint({ mode: "number" }),
    verificationAttempted: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // MVP policy: images only. To enable video, drop this constraint in a
    // migration; the `kind` enum and the rest of the table already support it.
    check(
      "media_assets_mvp_images_only",
      sql`${t.kind} = 'image' and ${t.mimeType} in ('image/jpeg', 'image/png', 'image/webp')`,
    ),
    check(
      "media_assets_size_valid",
      sql`${t.sizeBytes} > 0 and ${t.sizeBytes} <= 104857600`,
    ),
    check(
      "media_assets_dimensions_valid",
      sql`(${t.width} is null or ${t.width} > 0) and (${t.height} is null or ${t.height} > 0)`,
    ),
    check(
      "media_assets_checksum_format",
      sql`${t.checksumSha256} is null or ${t.checksumSha256} ~ '^[a-f0-9]{64}$'`,
    ),
    check(
      "media_assets_lifecycle_consistency",
      sql`(${t.status} <> 'verified' or ${t.verifiedAt} is not null) and ((${t.status} = 'deleted') = (${t.deletedAt} is not null))`,
    ),
    check(
      "media_assets_reservation_valid",
      sql`(${t.purpose} IS NULL AND ${t.uploadExpiresAt} IS NULL AND ${t.reservedBytes} IS NULL AND ${t.cleanupAfter} IS NULL AND ${t.stagingBytes} = 0)
        OR (${t.purpose} IS NOT NULL AND ${t.purpose} IN ('portfolio', 'appointment_reference', 'profile_photo')
          AND (${t.purpose} NOT IN ('appointment_reference', 'profile_photo') OR ${t.visibility} = 'private')
          AND ${t.uploadExpiresAt} IS NOT NULL AND ${t.reservedBytes} IS NOT NULL
          AND ${t.reservedBytes} >= ${t.stagingBytes} AND ${t.stagingBytes} >= 0
          AND (${t.stagingBytes} = 0 OR ${t.cleanupAfter} IS NOT NULL))`,
    ),
    // "My uploads", newest first.
    index("media_assets_owner_idx").on(t.ownerId, t.createdAt.desc()),
    // Abandoned-upload cleanup scans pending rows by age.
    index("media_assets_pending_idx")
      .on(t.createdAt)
      .where(sql`${t.status} = 'pending'`),
    index("media_assets_cleanup_idx")
      .on(t.cleanupAfter, t.id)
      .where(sql`${t.cleanupAfter} IS NOT NULL`),
  ],
);

/** Durable UTC-month accounting. Better Auth prunes its rate-limit table. */
export const mediaUsageCounters = pgTable(
  "media_usage_counters",
  {
    key: text().primaryKey(),
    count: bigint({ mode: "number" }).notNull(),
  },
  (t) => [check("media_usage_counters_positive", sql`${t.count} >= 0`)],
);
