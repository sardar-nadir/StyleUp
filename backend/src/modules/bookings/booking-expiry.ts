import "server-only";

import { sql } from "drizzle-orm";
import { bookings } from "@/infrastructure/db/schema";

/**
 * A request is answered at least this long before the appointment, so the
 * client is never left waiting until the last minute.
 */
export const CONFIRM_LEAD_MINUTES = 60;

export function pendingExpiresAt(now: Date, startsAt: Date, hours: number) {
  return new Date(
    Math.min(
      now.getTime() + hours * 3_600_000,
      startsAt.getTime() - CONFIRM_LEAD_MINUTES * 60_000,
    ),
  );
}

/** Legacy rows use the same rule when they have no snapshotted deadline. */
export function pendingExpirySql(hours: number) {
  return sql`coalesce(${bookings.pendingExpiresAt}, least(
    ${bookings.createdAt} + make_interval(hours => ${hours}::int),
    ${bookings.startsAt} - make_interval(mins => ${CONFIRM_LEAD_MINUTES}::int)
  ))`;
}
