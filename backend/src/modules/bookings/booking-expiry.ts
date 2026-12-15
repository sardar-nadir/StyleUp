import "server-only";

import { sql } from "drizzle-orm";
import { bookings } from "@/infrastructure/db/schema";

export function pendingExpiresAt(now: Date, startsAt: Date, hours: number) {
  return new Date(
    Math.min(now.getTime() + hours * 3_600_000, startsAt.getTime() - 1),
  );
}

/** Legacy rows use the same rule when they have no snapshotted deadline. */
export function pendingExpirySql(hours: number) {
  return sql`coalesce(${bookings.pendingExpiresAt}, least(
    ${bookings.createdAt} + make_interval(hours => ${hours}::int),
    ${bookings.startsAt} - interval '1 millisecond'
  ))`;
}
