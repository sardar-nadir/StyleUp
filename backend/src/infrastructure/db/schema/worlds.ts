import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth";
import { createdAt, timestamptz, updatedAt } from "./columns";
import { waitlistParticipantType } from "./enums";
import { clientProfiles, professionalProfiles } from "./identity";

/**
 * Beauty Worlds are data, not code. Every world always exists; "coming soon"
 * means `booking_enabled = false`. Rows are seeded (see seeds/beauty-worlds.ts),
 * and the capability flags are then managed operationally, never by re-seeding.
 */
export const beautyWorlds = pgTable(
  "beauty_worlds",
  {
    id: uuid().primaryKey().defaultRandom(),
    slug: text().notNull().unique(),
    name: text().notNull(),
    description: text(),
    sortOrder: smallint().notNull().default(0),
    /** Clients can book appointments in this world. */
    bookingEnabled: boolean().notNull().default(false),
    /** Professionals can publish Looks in this world. */
    contentEnabled: boolean().notNull().default(false),
    /** Clients and professionals can join the waitlist. */
    waitlistEnabled: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      "beauty_worlds_slug_format",
      sql`${t.slug} ~ '^[a-z][a-z0-9-]{1,30}$'`,
    ),
  ],
);

/** The worlds a professional works in. Services and Looks must belong to one. */
export const professionalWorlds = pgTable(
  "professional_worlds",
  {
    professionalId: uuid()
      .notNull()
      .references(() => professionalProfiles.id, { onDelete: "cascade" }),
    worldId: uuid()
      .notNull()
      .references(() => beautyWorlds.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({
      name: "professional_worlds_pkey",
      columns: [t.professionalId, t.worldId],
    }),
    // "Professionals in world X" for discovery.
    index("professional_worlds_world_idx").on(t.worldId, t.professionalId),
  ],
);

/**
 * The worlds a client follows, chosen at onboarding. Interest only: it shapes
 * the feed and profile, never what the client may book.
 */
export const clientWorlds = pgTable(
  "client_worlds",
  {
    clientId: uuid()
      .notNull()
      .references(() => clientProfiles.id, { onDelete: "cascade" }),
    worldId: uuid()
      .notNull()
      .references(() => beautyWorlds.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({
      name: "client_worlds_pkey",
      columns: [t.clientId, t.worldId],
    }),
  ],
);

/** Two-sided: clients and professionals register interest per world. */
export const worldWaitlist = pgTable(
  "world_waitlist",
  {
    id: uuid().primaryKey().defaultRandom(),
    worldId: uuid()
      .notNull()
      .references(() => beautyWorlds.id, { onDelete: "restrict" }),
    // Cascade is deliberate: deleting a user removes their waitlist entries.
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    participantType: waitlistParticipantType().notNull(),
    /** Set when the participant is told the world has launched. */
    notifiedAt: timestamptz(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("world_waitlist_identity_key").on(
      t.userId,
      t.worldId,
      t.participantType,
    ),
    // Counting and exporting a world's waitlist by side, in sign-up order.
    index("world_waitlist_world_idx").on(
      t.worldId,
      t.participantType,
      t.createdAt,
    ),
  ],
);

/** Email-only launch interest from the public landing page. */
export const worldWaitlistEmails = pgTable(
  "world_waitlist_emails",
  {
    id: uuid().primaryKey().defaultRandom(),
    worldId: uuid()
      .notNull()
      .references(() => beautyWorlds.id, { onDelete: "restrict" }),
    email: text().notNull(),
    // Match JavaScript's millisecond cursor precision.
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "world_waitlist_emails_canonical",
      sql`${t.email} = lower(btrim(${t.email})) and char_length(${t.email}) between 1 and 254`,
    ),
    unique("world_waitlist_emails_world_email_key").on(t.worldId, t.email),
    index("world_waitlist_emails_cursor_idx").on(t.createdAt, t.id),
  ],
);
