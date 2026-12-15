/**
 * Local-time scheduling rules. These store wall-clock times ("Monday 09:00");
 * they are interpreted in `professional_profiles.timezone` when slots are
 * calculated. Absolute instants live only on bookings (timestamptz). Slots are
 * computed on demand from these rules, the service duration and existing
 * bookings; they are never stored.
 *
 * Weekly intervals for one professional/location/day cannot overlap (exclusion
 * constraint in the custom migration). Intervals cannot cross midnight: split
 * them into two rows.
 */
import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  index,
  pgTable,
  smallint,
  text,
  time,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, updatedAt } from "./columns";
import { availabilityExceptionType } from "./enums";
import { professionalProfiles } from "./identity";
import { professionalLocations } from "./services";

export const workingHours = pgTable(
  "working_hours",
  {
    id: uuid().primaryKey().defaultRandom(),
    professionalId: uuid()
      .notNull()
      .references(() => professionalProfiles.id, { onDelete: "cascade" }),
    /** Null means the hours apply wherever the professional works. */
    locationId: uuid(),
    /** ISO weekday: 1 = Monday ... 7 = Sunday. */
    dayOfWeek: smallint().notNull(),
    startTime: time().notNull(),
    endTime: time().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: "working_hours_location_fkey",
      columns: [t.locationId, t.professionalId],
      foreignColumns: [
        professionalLocations.id,
        professionalLocations.professionalId,
      ],
    }).onDelete("cascade"),
    check("working_hours_day_valid", sql`${t.dayOfWeek} between 1 and 7`),
    check("working_hours_interval_valid", sql`${t.endTime} > ${t.startTime}`),
    // Lookups by professional and weekday are served by the gist index behind
    // working_hours_no_overlap (custom migration), which leads with them.
  ],
);

/** One-off changes to the weekly rules, by local calendar date. */
export const availabilityExceptions = pgTable(
  "availability_exceptions",
  {
    id: uuid().primaryKey().defaultRandom(),
    professionalId: uuid()
      .notNull()
      .references(() => professionalProfiles.id, { onDelete: "cascade" }),
    locationId: uuid(),
    /** Local calendar date in the professional's timezone. */
    date: date({ mode: "string" }).notNull(),
    type: availabilityExceptionType().notNull(),
    /** Both null = the whole day. */
    startTime: time(),
    endTime: time(),
    /** Private note (holiday, break, training). Never shown publicly. */
    reason: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: "availability_exceptions_location_fkey",
      columns: [t.locationId, t.professionalId],
      foreignColumns: [
        professionalLocations.id,
        professionalLocations.professionalId,
      ],
    }).onDelete("cascade"),
    check(
      "availability_exceptions_times_paired",
      sql`(${t.startTime} is null) = (${t.endTime} is null)`,
    ),
    check(
      "availability_exceptions_interval_valid",
      sql`${t.startTime} is null or ${t.endTime} > ${t.startTime}`,
    ),
    // Extra availability must say when.
    check(
      "availability_exceptions_available_needs_times",
      sql`${t.type} <> 'available' or ${t.startTime} is not null`,
    ),
    check(
      "availability_exceptions_reason_length",
      sql`${t.reason} is null or char_length(${t.reason}) <= 200`,
    ),
    // Exceptions for a professional over a date range.
    index("availability_exceptions_lookup_idx").on(t.professionalId, t.date),
  ],
);
