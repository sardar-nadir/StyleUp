/**
 * Looks are the one content model. A professional's portfolio is their
 * published Looks, and GlowFeed is published public Looks across professionals;
 * neither has a table of its own.
 */
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, timestamptz, updatedAt } from "./columns";
import { lookStatus, lookVisibility } from "./enums";
import { mediaAssets } from "./media";
import { services } from "./services";
import { professionalWorlds } from "./worlds";

/**
 * How the cover sits in its GlowFeed thumbnail: the zoom (1 fills the frame)
 * and the frame's centre, as fractions of the photo.
 */
export type CoverCrop = { x: number; y: number; zoom: number };

export const looks = pgTable(
  "looks",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Short, non-guessable identifier used in share links (/l/<public_id>). */
    publicId: text().notNull().unique(),
    professionalId: uuid().notNull(),
    worldId: uuid().notNull(),
    title: text().notNull(),
    description: text(),
    /** Null until the professional frames the cover. */
    coverCrop: jsonb().$type<CoverCrop>(),
    status: lookStatus().notNull().default("draft"),
    visibility: lookVisibility().notNull().default("public"),
    publishedAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: "looks_professional_world_fkey",
      columns: [t.professionalId, t.worldId],
      foreignColumns: [
        professionalWorlds.professionalId,
        professionalWorlds.worldId,
      ],
    }).onDelete("restrict"),
    // Target for look_services' composite FK.
    unique("looks_id_professional_world_key").on(
      t.id,
      t.professionalId,
      t.worldId,
    ),
    check(
      "looks_public_id_format",
      sql`${t.publicId} ~ '^[A-Za-z0-9_-]{8,32}$'`,
    ),
    check("looks_title_length", sql`char_length(${t.title}) between 1 and 120`),
    check(
      "looks_description_length",
      sql`${t.description} is null or char_length(${t.description}) <= 2000`,
    ),
    check(
      "looks_published_has_timestamp",
      sql`${t.status} <> 'published' or ${t.publishedAt} is not null`,
    ),
    // GlowFeed: newest first, keyset-paginated on (published_at, id).
    index("looks_feed_idx")
      .on(t.publishedAt.desc(), t.id.desc())
      .where(sql`${t.status} = 'published' and ${t.visibility} = 'public'`),
    // Feed filtered to one Beauty World.
    index("looks_world_feed_idx")
      .on(t.worldId, t.publishedAt.desc(), t.id.desc())
      .where(sql`${t.status} = 'published' and ${t.visibility} = 'public'`),
    // A professional's portfolio. Includes unlisted Looks, which their own
    // profile may show; the query decides.
    index("looks_portfolio_idx")
      .on(t.professionalId, t.publishedAt.desc(), t.id.desc())
      .where(sql`${t.status} = 'published'`),
  ],
);

/** A Look can have several images; `position` 0 is the cover. */
export const lookMedia = pgTable(
  "look_media",
  {
    lookId: uuid()
      .notNull()
      .references(() => looks.id, { onDelete: "cascade" }),
    mediaId: uuid()
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "restrict" }),
    position: smallint().notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ name: "look_media_pkey", columns: [t.lookId, t.mediaId] }),
    unique("look_media_position_key").on(t.lookId, t.position),
    check("look_media_position_range", sql`${t.position} between 0 and 9`),
    // A trigger (custom migration) also requires that the media belongs to the
    // Look's owner.
    index("look_media_media_idx").on(t.mediaId),
  ],
);

/**
 * Links a Look to the services it can be booked as. The composite foreign keys
 * guarantee the Look and the service share the same professional and world.
 */
export const lookServices = pgTable(
  "look_services",
  {
    lookId: uuid().notNull(),
    serviceId: uuid().notNull(),
    professionalId: uuid().notNull(),
    worldId: uuid().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({
      name: "look_services_pkey",
      columns: [t.lookId, t.serviceId],
    }),
    foreignKey({
      name: "look_services_look_fkey",
      columns: [t.lookId, t.professionalId, t.worldId],
      foreignColumns: [looks.id, looks.professionalId, looks.worldId],
    }).onDelete("cascade"),
    foreignKey({
      name: "look_services_service_fkey",
      columns: [t.serviceId, t.professionalId, t.worldId],
      foreignColumns: [services.id, services.professionalId, services.worldId],
    }).onDelete("restrict"),
    // Looks that can be booked as a given service.
    index("look_services_service_idx").on(t.serviceId),
  ],
);
