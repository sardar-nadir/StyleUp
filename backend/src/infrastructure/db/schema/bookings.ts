/**
 * Appointments, reusable across every Beauty World.
 *
 * Double-booking protection is a PostgreSQL exclusion constraint,
 * `bookings_no_overlap`, created in the custom migration (Drizzle cannot express
 * EXCLUDE). It makes overlapping active bookings for one professional
 * impossible, even under concurrent requests from many backend instances.
 *
 * A booking snapshots the service name, duration, price and currency, so history
 * stays accurate when a professional later edits the service. Client service or
 * haircut history is derived from `status = 'completed'` bookings; it has no
 * table of its own.
 */
import { sql } from "drizzle-orm";
import {
  char,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth";
import { createdAt, timestamptz, updatedAt } from "./columns";
import { bookingStatus } from "./enums";
import { looks } from "./looks";
import { mediaAssets } from "./media";
import { professionalLocations, services } from "./services";

export const bookings = pgTable(
  "bookings",
  {
    id: uuid().primaryKey().defaultRandom(),
    clientUserId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    professionalId: uuid().notNull(),
    serviceId: uuid().notNull(),
    worldId: uuid().notNull(),
    /** Null for mobile or location-independent appointments. */
    locationId: uuid(),
    locationSnapshot: jsonb().$type<BookingLocationSnapshot>(),
    /** The Look this booking was started from, if any. */
    lookId: uuid().references(() => looks.id, { onDelete: "set null" }),
    status: bookingStatus().notNull().default("pending"),
    startsAt: timestamptz().notNull(),
    endsAt: timestamptz().notNull(),
    // Snapshots taken at booking time.
    serviceName: text().notNull(),
    serviceDurationMinutes: integer().notNull(),
    priceMinor: integer().notNull(),
    currency: char({ length: 3 }).notNull(),
    clientNote: text(),
    cancelledAt: timestamptz(),
    cancelledByUserId: uuid().references(() => users.id, {
      onDelete: "restrict",
    }),
    cancellationReason: text(),
    /** Client-supplied key making retried creation requests safe. */
    idempotencyKey: text(),
    requestFingerprint: text(),
    pendingExpiresAt: timestamptz(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Service, professional and world must agree (no cross-professional bookings).
    foreignKey({
      name: "bookings_service_fkey",
      columns: [t.serviceId, t.professionalId, t.worldId],
      foreignColumns: [services.id, services.professionalId, services.worldId],
    }).onDelete("restrict"),
    foreignKey({
      name: "bookings_location_fkey",
      columns: [t.locationId, t.professionalId],
      foreignColumns: [
        professionalLocations.id,
        professionalLocations.professionalId,
      ],
    }).onDelete("restrict"),
    check("bookings_time_order", sql`${t.endsAt} > ${t.startsAt}`),
    check(
      "bookings_duration_valid",
      sql`${t.serviceDurationMinutes} between 5 and 720`,
    ),
    // The reserved window is exactly the snapshotted service duration.
    check(
      "bookings_window_matches_duration",
      sql`${t.endsAt} = ${t.startsAt} + make_interval(mins => ${t.serviceDurationMinutes})`,
    ),
    check("bookings_price_valid", sql`${t.priceMinor} >= 0`),
    check("bookings_currency_format", sql`${t.currency} ~ '^[A-Z]{3}$'`),
    check(
      "bookings_cancellation_consistency",
      sql`((${t.status} = 'cancelled') = (${t.cancelledAt} is not null)) and (${t.cancelledByUserId} is null or ${t.cancelledAt} is not null)`,
    ),
    check(
      "bookings_text_lengths",
      sql`(${t.clientNote} is null or char_length(${t.clientNote}) <= 500) and (${t.cancellationReason} is null or char_length(${t.cancellationReason}) <= 500)`,
    ),
    check(
      "bookings_idempotency_key_length",
      sql`${t.idempotencyKey} is null or char_length(${t.idempotencyKey}) between 8 and 128`,
    ),
    // A retried create returns the original booking instead of a second one.
    uniqueIndex("bookings_idempotency_key")
      .on(t.clientUserId, t.idempotencyKey)
      .where(sql`${t.idempotencyKey} is not null`),
    // Professional calendar views, by date range.
    index("bookings_professional_start_idx").on(t.professionalId, t.startsAt),
    // A client's upcoming and past bookings, newest first.
    index("bookings_client_start_idx").on(t.clientUserId, t.startsAt.desc()),
    index("bookings_pending_expiry_idx")
      .on(t.pendingExpiresAt, t.id)
      .where(sql`${t.status} = 'pending'`),
    // Not indexed here, on purpose: bookings_no_overlap (gist, custom migration)
    // serves "active bookings for professional P overlapping range R".
  ],
);

export interface BookingLocationSnapshot {
  label: string;
  city: string;
  region: string | null;
  countryCode: string;
  addressLine1: string | null;
  addressLine2: string | null;
  postalCode: string | null;
  timezone: string;
}

/** The visual reference chosen for a booking, preserved as it was at booking time. */
export const bookingReferences = pgTable(
  "booking_references",
  {
    id: uuid().primaryKey().defaultRandom(),
    bookingId: uuid()
      .notNull()
      .references(() => bookings.id, { onDelete: "restrict" }),
    /** The image itself: a Look's media, or the client's private upload. */
    mediaId: uuid()
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "restrict" }),
    /** Set when the reference came from an existing Look. */
    lookId: uuid().references(() => looks.id, { onDelete: "set null" }),
    lookTitleSnapshot: text(),
    position: smallint().notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    unique("booking_references_booking_media_key").on(t.bookingId, t.mediaId),
    unique("booking_references_booking_position_key").on(
      t.bookingId,
      t.position,
    ),
    check(
      "booking_references_position_range",
      sql`${t.position} between 0 and 4`,
    ),
    index("booking_references_media_idx").on(t.mediaId),
  ],
);

/** Append-only record of every status change. Written in the same transaction as the change. */
export const bookingStatusHistory = pgTable(
  "booking_status_history",
  {
    id: uuid().primaryKey().defaultRandom(),
    bookingId: uuid()
      .notNull()
      .references(() => bookings.id, { onDelete: "restrict" }),
    fromStatus: bookingStatus(),
    toStatus: bookingStatus().notNull(),
    changedByUserId: uuid().references(() => users.id, {
      onDelete: "restrict",
    }),
    reason: text(),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      "booking_status_history_changed",
      sql`${t.fromStatus} is null or ${t.fromStatus} <> ${t.toStatus}`,
    ),
    check(
      "booking_status_history_reason_length",
      sql`${t.reason} is null or char_length(${t.reason}) <= 500`,
    ),
    index("booking_status_history_booking_idx").on(t.bookingId, t.createdAt),
  ],
);
