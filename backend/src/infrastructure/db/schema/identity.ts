/**
 * Public identity, kept apart from authentication (auth.ts). Identity is
 * independent of Beauty Worlds: worlds attach to professionals, not to users.
 *
 * Roles: `users.role` is the single authorization role. A professional who also
 * wants to book as a client later is supported by adding a `user_roles` table
 * (user_id, role) and reading it alongside `users.role`; no existing column or
 * row has to be dropped.
 */
import { sql } from "drizzle-orm";
import { boolean, check, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { users } from "./auth";
import { createdAt, updatedAt } from "./columns";
import { mediaAssets } from "./media";

/**
 * The immutable public identifier of a user (shareable as /glowid/<glow_id>).
 * Rows can be neither changed nor deleted: a trigger in the custom migration
 * enforces it, so an ID is never reassigned to someone else.
 */
export const glowIds = pgTable(
  "glow_ids",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "restrict" }),
    glowId: text().notNull().unique(),
    createdAt: createdAt(),
  },
  (t) => [
    // Lowercase only, so uniqueness is case-insensitive by construction.
    check("glow_ids_format", sql`${t.glowId} ~ '^[a-z0-9][a-z0-9._-]{2,29}$'`),
  ],
);

export const clientProfiles = pgTable(
  "client_profiles",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "restrict" }),
    displayName: text().notNull(),
    bio: text(),
    city: text(),
    avatarMediaId: uuid().references(() => mediaAssets.id, {
      onDelete: "set null",
    }),
    /** Opt-in: a client's profile is private until they share it. */
    isPublic: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      "client_profiles_display_name_length",
      sql`char_length(${t.displayName}) between 1 and 80`,
    ),
    check(
      "client_profiles_bio_length",
      sql`${t.bio} is null or char_length(${t.bio}) <= 500`,
    ),
  ],
);

export const professionalProfiles = pgTable(
  "professional_profiles",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "restrict" }),
    /** Mutable public handle for /p/<slug>. GlowID remains the stable identity. */
    slug: text().notNull().unique(),
    displayName: text().notNull(),
    bio: text(),
    businessName: text(),
    websiteUrl: text(),
    /** IANA zone (e.g. Europe/London); validated in application code. */
    timezone: text().notNull(),
    avatarMediaId: uuid().references(() => mediaAssets.id, {
      onDelete: "set null",
    }),
    /** Hidden from discovery until the professional publishes the profile. */
    isPublic: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      "professional_profiles_slug_format",
      sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(${t.slug}) between 3 and 40`,
    ),
    check(
      "professional_profiles_display_name_length",
      sql`char_length(${t.displayName}) between 1 and 80`,
    ),
    check(
      "professional_profiles_bio_length",
      sql`${t.bio} is null or char_length(${t.bio}) <= 1000`,
    ),
    check(
      "professional_profiles_business_name_length",
      sql`${t.businessName} is null or char_length(${t.businessName}) between 1 and 120`,
    ),
    // Blocks javascript:/data: URLs from ever being stored.
    check(
      "professional_profiles_website_https",
      sql`${t.websiteUrl} is null or ${t.websiteUrl} ~ '^https?://'`,
    ),
    check(
      "professional_profiles_timezone_present",
      sql`char_length(${t.timezone}) > 0`,
    ),
  ],
);
