import { z } from "zod";
import { BOOKING_STATUSES } from "@/infrastructure/db/schema/enums";
import { paginationQuerySchema } from "@/server/http/pagination";
import { multiLineOrNull } from "@/shared/validation/text";

const uuid = z.uuid().transform((value) => value.toLowerCase());
const instant = z.iso.datetime({ offset: true });
export const lookPublicIdSchema = z.string().regex(/^[A-Za-z0-9_-]{8,32}$/);
const dates = { from: instant.optional(), to: instant.optional() };
const increasing = (q: { from?: string; to?: string }) =>
  !q.from || !q.to || Date.parse(q.from) < Date.parse(q.to);

export const createBookingSchema = z.strictObject({
  serviceId: uuid,
  locationId: uuid,
  startsAt: instant.transform((value) => new Date(value).toISOString()),
  lookPublicId: lookPublicIdSchema.optional(),
  referenceLookPublicId: lookPublicIdSchema.optional(),
  referenceMediaIds: z
    .array(uuid)
    .max(5)
    .default([])
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "References must be unique",
    ),
  clientNote: multiLineOrNull(500).default(null),
});
export const bookingIdParams = z.strictObject({ bookingId: uuid });
export const bookingReferenceParams = bookingIdParams.extend({ mediaId: uuid });
export const idempotencyKeySchema = z
  .string()
  .regex(
    /^[A-Za-z0-9_-]{8,128}$/,
    "Use an 8–128 character Idempotency-Key header",
  );
export const cancelBookingSchema = z.strictObject({
  reason: multiLineOrNull(500).default(null),
  /**
   * Cancel only if the booking is still in this status, so a decline sent from
   * a stale screen cannot cancel an appointment that was confirmed meanwhile.
   */
  expectedStatus: z.enum(["pending", "confirmed"]).optional(),
});
export const bookingsQuerySchema = paginationQuerySchema
  .extend({
    ...dates,
    status: z.enum(BOOKING_STATUSES).optional(),
    view: z.enum(["all", "upcoming", "past"]).default("all"),
  })
  .strict()
  .refine(increasing, {
    path: ["to"],
    message: "Use an increasing date range",
  });
export const historyQuerySchema = paginationQuerySchema
  .extend(dates)
  .strict()
  .refine(increasing, {
    path: ["to"],
    message: "Use an increasing date range",
  });
export const availabilityQuerySchema = z
  .strictObject({
    ...dates,
    serviceId: uuid.optional(),
    locationId: uuid.optional(),
    limit: paginationQuerySchema.shape.limit,
  })
  .refine(increasing, {
    path: ["to"],
    message: "Use an increasing date range",
  });
export const serviceAvailabilityQuerySchema = z
  .strictObject({
    ...dates,
    locationId: uuid.optional(),
    limit: paginationQuerySchema.shape.limit,
  })
  .refine(increasing, {
    path: ["to"],
    message: "Use an increasing date range",
  });
export type BookingInput = z.output<typeof createBookingSchema>;
export type BookingsQuery = z.output<typeof bookingsQuerySchema>;
