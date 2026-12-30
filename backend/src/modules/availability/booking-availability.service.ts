import "server-only";

import { getBookingEnv } from "@/config/env/server";
import { getDb } from "@/infrastructure/db/client";
import type { DbExecutor } from "@/infrastructure/db/types";
import { CONFIRM_LEAD_MINUTES } from "@/modules/bookings/booking-expiry";
import { requirePublicProfessional } from "@/modules/professionals/professional-access.service";
import { NotFoundError, ValidationError } from "@/shared/errors";

import {
  listBookableTargets,
  loadAvailabilityRows,
  type BookableTarget,
} from "./booking-availability.repository";
import { DAY, MINUTE, offsetWindows, openWindows, slotsIn } from "./slots";

export {
  hasWorkingHoursAtLocation,
  listBookableTargets,
} from "./booking-availability.repository";

const MAX_LOCATIONS = 10;
const PREVIEW_OFFERS = 40;
const PREVIEW_PROFESSIONALS = 12;

export type AvailabilityQuery = {
  from?: string;
  to?: string;
  serviceId?: string;
  locationId?: string;
  limit: number;
};

export function bookingRange(now: Date) {
  const options = getBookingEnv();
  return {
    // The notice is the professional's time to answer, before the deadline.
    from:
      now.getTime() +
      (CONFIRM_LEAD_MINUTES + options.BOOKING_MIN_NOTICE_MINUTES) * MINUTE,
    to: now.getTime() + options.BOOKING_HORIZON_DAYS * DAY,
    interval: options.BOOKING_SLOT_MINUTES,
    pendingHours: options.BOOKING_PENDING_EXPIRY_HOURS,
  };
}

export async function findTargetSlots(
  tx: DbExecutor,
  targets: BookableTarget[],
  now: Date,
  from: number,
  to: number,
  limit: number,
) {
  const policy = bookingRange(now);
  const start = Math.max(policy.from, from);
  const end = Math.min(policy.to, to);
  if (!targets.length || start >= end) return [];
  const rulesEnd = Math.min(policy.to, end + DAY / 2);
  const professionalIds = [
    ...new Set(targets.map((target) => target.professionalId)),
  ];
  const rows = await loadAvailabilityRows(
    tx,
    professionalIds,
    start,
    rulesEnd,
    now,
    policy.pendingHours,
  );
  const weekly = Map.groupBy(rows.weekly, (row) => row.professionalId);
  const exceptions = Map.groupBy(rows.exceptions, (row) => row.professionalId);
  const busy = Map.groupBy(rows.busy, (row) => row.professionalId);
  const offsets = new Map<string, ReturnType<typeof offsetWindows>>();
  const windows = new Map<string, ReturnType<typeof openWindows>>();
  const results = new Map<string, ReturnType<typeof slotsIn>>();
  return targets.flatMap((target) => {
    let offset = offsets.get(target.timezone);
    if (!offset) {
      offset = offsetWindows(target.timezone, start, rulesEnd);
      offsets.set(target.timezone, offset);
    }
    let open = windows.get(target.location.id);
    if (!open) {
      open = openWindows(
        offset,
        weekly.get(target.professionalId) ?? [],
        exceptions.get(target.professionalId) ?? [],
        (busy.get(target.professionalId) ?? []).map((row) => ({
          start: row.startsAt.getTime(),
          end: row.endsAt.getTime(),
        })),
        target.location.id,
      );
      windows.set(target.location.id, open);
    }
    const key = target.location.id + ":" + target.durationMinutes;
    let slots = results.get(key);
    if (!slots) {
      slots = slotsIn(open, offset, {
        from: start,
        to: end,
        duration: target.durationMinutes,
        interval: policy.interval,
        limit,
      });
      results.set(key, slots);
    }
    return slots.map((slot) => ({ target, ...slot }));
  });
}

type PreviewSlot = { startsAt: string; locationId: string; timezone: string };

/** The preview limits bound work on mixed-professional pages. */
export async function upcomingSlotsByService(
  tx: DbExecutor,
  offers: { professionalId: string; serviceId: string }[],
  count: 1 | 2,
  locationIds?: string[],
) {
  const unique = [
    ...new Map(offers.map((offer) => [offer.serviceId, offer])).values(),
  ];
  const ids = [...new Set(unique.map((offer) => offer.professionalId))].slice(
    0,
    PREVIEW_PROFESSIONALS,
  );
  const selected = unique
    .filter((offer) => ids.includes(offer.professionalId))
    .slice(0, PREVIEW_OFFERS);
  const result = new Map<string, PreviewSlot[]>();
  if (!selected.length) return result;
  const targets = await listBookableTargets(tx, ids, {
    serviceIds: selected.map((offer) => offer.serviceId),
    locationIds,
    limit: PREVIEW_OFFERS * MAX_LOCATIONS,
  });
  const now = new Date();
  const { from, to } = bookingRange(now);
  const slots = await findTargetSlots(tx, targets, now, from, to, count);
  slots.sort((a, b) => a.start - b.start);
  for (const { target, start } of slots) {
    const previous = result.get(target.serviceId) ?? [];
    if (previous.length === count) continue;
    const startsAt = new Date(start).toISOString();
    // A time offered at multiple locations only takes one preview position.
    if (previous.at(-1)?.startsAt === startsAt) continue;
    previous.push({
      startsAt,
      locationId: target.location.id,
      timezone: target.timezone,
    });
    result.set(target.serviceId, previous);
  }
  return result;
}

export async function nextAvailableByService(
  tx: DbExecutor,
  offers: { professionalId: string; serviceId: string }[],
  locationIds?: string[],
) {
  const slots = await upcomingSlotsByService(tx, offers, 1, locationIds);
  return new Map(
    Array.from(slots, ([serviceId, [slot]]) => [serviceId, slot!.startsAt]),
  );
}

export async function availabilityFor(
  tx: DbExecutor,
  professionalId: string,
  query: AvailabilityQuery,
  now = new Date(),
) {
  const rule = bookingRange(now);
  const from = query.from ? Date.parse(query.from) : rule.from;
  const to = query.to ? Date.parse(query.to) : rule.to;
  if (
    (query.from && query.to && to <= from) ||
    (query.from &&
      query.to &&
      to - from > getBookingEnv().BOOKING_HORIZON_DAYS * DAY)
  ) {
    throw new ValidationError([
      {
        path: "to",
        message: "Use an increasing date range within the booking horizon",
      },
    ]);
  }
  const targets = await listBookableTargets(tx, [professionalId], {
    serviceIds: query.serviceId ? [query.serviceId] : undefined,
    locationId: query.locationId,
    limit: query.serviceId ? MAX_LOCATIONS : PREVIEW_OFFERS * MAX_LOCATIONS,
  });
  if ((query.serviceId || query.locationId) && !targets.length)
    throw new NotFoundError();
  const slots = await findTargetSlots(tx, targets, now, from, to, query.limit);
  slots.sort(
    (a, b) =>
      a.start - b.start ||
      a.target.serviceId.localeCompare(b.target.serviceId) ||
      a.target.location.id.localeCompare(b.target.location.id),
  );
  return slots.slice(0, query.limit).map(({ target, start, end }) => ({
    serviceId: target.serviceId,
    locationId: target.location.id,
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(end).toISOString(),
  }));
}

export function getAvailability(identifier: string, query: AvailabilityQuery) {
  return getDb().transaction(
    async (tx) => {
      const profile = await requirePublicProfessional(tx, identifier);
      return availabilityFor(tx, profile.id, query);
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
