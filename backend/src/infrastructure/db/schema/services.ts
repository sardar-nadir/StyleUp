import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, updatedAt } from "./columns";
import { professionalProfiles } from "./identity";
import { professionalWorlds } from "./worlds";

/**
 * Where a professional works. A professional may have several; mobile-only
 * professionals can have none. Coordinates are optional but all-or-nothing.
 *
 * Discovery uses plain latitude/longitude with a bounding-box prefilter (see
 * docs/database.md). PostGIS can be layered on later by adding a generated
 * geography column and a GiST index, without changing these columns.
 */
export const professionalLocations = pgTable(
  "professional_locations",
  {
    id: uuid().primaryKey().defaultRandom(),
    professionalId: uuid()
      .notNull()
      .references(() => professionalProfiles.id, { onDelete: "cascade" }),
    label: text().notNull(),
    addressLine1: text(),
    addressLine2: text(),
    city: text().notNull(),
    region: text(),
    postalCode: text(),
    countryCode: char({ length: 2 }).notNull(),
    latitude: doublePrecision(),
    longitude: doublePrecision(),
    /** When false, public views show only the city, never the street address. */
    isAddressPublic: boolean().notNull().default(false),
    isPrimary: boolean().notNull().default(false),
    isActive: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Lets bookings and schedules reference (location, professional) together,
    // so a location can only be used by the professional who owns it.
    unique("professional_locations_id_professional_key").on(
      t.id,
      t.professionalId,
    ),
    check(
      "professional_locations_label_length",
      sql`char_length(${t.label}) between 1 and 80`,
    ),
    check(
      "professional_locations_country_code_format",
      sql`${t.countryCode} ~ '^[A-Z]{2}$'`,
    ),
    check(
      "professional_locations_coordinates_valid",
      sql`(${t.latitude} is null) = (${t.longitude} is null) and (${t.latitude} is null or (${t.latitude} between -90 and 90 and ${t.longitude} between -180 and 180))`,
    ),
    index("professional_locations_professional_idx").on(t.professionalId),
    // At most one primary location per professional.
    uniqueIndex("professional_locations_one_primary_key")
      .on(t.professionalId)
      .where(sql`${t.isPrimary}`),
    // Nearby search: bounding-box prefilter on active, geocoded locations.
    index("professional_locations_geo_idx")
      .on(t.latitude, t.longitude)
      .where(sql`${t.isActive} and ${t.latitude} is not null`),
    // "Professionals in <city>".
    index("professional_locations_city_idx")
      .on(t.countryCode, sql`lower(${t.city})`)
      .where(sql`${t.isActive}`),
  ],
);

/**
 * A bookable service. Generic across worlds. Prices are integer minor units
 * (e.g. cents) with an ISO 4217 code, never floats.
 *
 * Services are deactivated, not deleted: bookings reference them, and a booking
 * keeps its own snapshot of name, price and duration anyway.
 */
export const services = pgTable(
  "services",
  {
    id: uuid().primaryKey().defaultRandom(),
    professionalId: uuid().notNull(),
    worldId: uuid().notNull(),
    name: text().notNull(),
    description: text(),
    priceMinor: integer().notNull(),
    currency: char({ length: 3 }).notNull(),
    durationMinutes: integer().notNull(),
    isActive: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // A professional can only sell services in worlds they belong to.
    foreignKey({
      name: "services_professional_world_fkey",
      columns: [t.professionalId, t.worldId],
      foreignColumns: [
        professionalWorlds.professionalId,
        professionalWorlds.worldId,
      ],
    }).onDelete("restrict"),
    // Target for composite FKs from looks, look_services and bookings, which is
    // how "this service belongs to this professional and world" is enforced.
    unique("services_id_professional_world_key").on(
      t.id,
      t.professionalId,
      t.worldId,
    ),
    check(
      "services_name_length",
      sql`char_length(${t.name}) between 1 and 120`,
    ),
    check(
      "services_description_length",
      sql`${t.description} is null or char_length(${t.description}) <= 1000`,
    ),
    check(
      "services_price_valid",
      sql`${t.priceMinor} >= 0 and ${t.priceMinor} <= 100000000`,
    ),
    check("services_currency_format", sql`${t.currency} ~ '^[A-Z]{3}$'`),
    check(
      "services_duration_valid",
      sql`${t.durationMinutes} between 5 and 720`,
    ),
    // A professional's service list (owner sees inactive ones too).
    index("services_professional_idx").on(t.professionalId, t.isActive),
    // "Active services in world X" for discovery filters.
    index("services_world_idx")
      .on(t.worldId, t.professionalId)
      .where(sql`${t.isActive}`),
  ],
);
