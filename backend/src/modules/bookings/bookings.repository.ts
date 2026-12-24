import "server-only";

import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  or,
  sql,
} from "drizzle-orm";
import {
  bookings,
  bookingReferences,
  bookingStatusHistory,
  beautyWorlds,
  clientProfiles,
  glowIds,
  lookMedia,
  looks,
  lookServices,
  mediaAssets,
  professionalProfiles,
  services,
  users,
} from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";
import type { AuthUser } from "@/modules/auth/authorization";
import { publicPortfolioMediaFilter } from "@/modules/media/portfolio-media.service";
import { pendingExpirySql } from "./booking-expiry";
import type { BookingsQuery } from "./bookings.schemas";

type NewBooking = typeof bookings.$inferInsert;
export type BookingRow = typeof bookings.$inferSelect;

export async function lockBookingKey(
  tx: DbExecutor,
  clientId: string,
  key: string,
) {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${clientId + ":" + key}, 713009))`,
  );
}

export async function findBookingByKey(
  db: DbExecutor,
  clientId: string,
  key: string,
) {
  const [row] = await db
    .select()
    .from(bookings)
    .where(
      and(
        eq(bookings.clientUserId, clientId),
        eq(bookings.idempotencyKey, key),
      ),
    )
    .limit(1);
  return row;
}

export async function findServiceOwner(db: DbExecutor, serviceId: string) {
  const [row] = await db
    .select({ professionalId: services.professionalId })
    .from(services)
    .where(eq(services.id, serviceId))
    .limit(1);
  return row?.professionalId;
}

export async function lockBookingProfessional(
  tx: DbExecutor,
  professionalId: string,
) {
  const [row] = await tx
    .select({ userId: professionalProfiles.userId })
    .from(professionalProfiles)
    .where(eq(professionalProfiles.id, professionalId))
    .for("update");
  return row?.userId;
}

export function lockBookingAccounts(tx: DbExecutor, ids: string[]) {
  return tx
    .select({
      id: users.id,
      status: users.status,
      role: users.role,
      verified: users.emailVerified,
    })
    .from(users)
    .where(inArray(users.id, ids))
    .orderBy(asc(users.id))
    .for("share");
}

function participant(user: AuthUser) {
  return user.role === "CLIENT"
    ? eq(bookings.clientUserId, user.id)
    : eq(professionalProfiles.userId, user.id);
}

export async function findParticipantBooking(
  db: DbExecutor,
  user: AuthUser,
  id: string,
  lock: boolean,
) {
  const query = db
    .select({ booking: bookings })
    .from(bookings)
    .innerJoin(
      professionalProfiles,
      eq(professionalProfiles.id, bookings.professionalId),
    )
    .where(and(eq(bookings.id, id), participant(user)))
    .limit(1);
  const [row] = await (lock ? query.for("update", { of: bookings }) : query);
  return row?.booking;
}

/** Public identity of the professionals behind these bookings, for participants. */
export function findBookingProfessionals(db: DbExecutor, ids: string[]) {
  if (!ids.length) return Promise.resolve([]);
  return db
    .select({
      id: professionalProfiles.id,
      glowId: glowIds.glowId,
      slug: professionalProfiles.slug,
      displayName: professionalProfiles.displayName,
    })
    .from(professionalProfiles)
    .innerJoin(glowIds, eq(glowIds.userId, professionalProfiles.userId))
    .where(inArray(professionalProfiles.id, ids));
}

/** The booked clients' public identity: display name and GlowID only. */
export function findBookingClients(db: DbExecutor, userIds: string[]) {
  if (!userIds.length) return Promise.resolve([]);
  return db
    .select({
      userId: clientProfiles.userId,
      glowId: glowIds.glowId,
      displayName: clientProfiles.displayName,
    })
    .from(clientProfiles)
    .innerJoin(glowIds, eq(glowIds.userId, clientProfiles.userId))
    .where(inArray(clientProfiles.userId, userIds));
}

export function listParticipantBookings(
  db: DbExecutor,
  user: AuthUser,
  query: BookingsQuery,
  now: Date,
  pendingHours: number,
  after?: [string, string],
) {
  const upcoming = query.view === "upcoming";
  const key = sql<string>`to_char(${bookings.startsAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
  return db
    .select({ booking: bookings, cursorTime: key })
    .from(bookings)
    .innerJoin(
      professionalProfiles,
      eq(professionalProfiles.id, bookings.professionalId),
    )
    .where(
      and(
        participant(user),
        query.status ? eq(bookings.status, query.status) : undefined,
        query.from ? gte(bookings.startsAt, new Date(query.from)) : undefined,
        query.to ? lt(bookings.startsAt, new Date(query.to)) : undefined,
        upcoming
          ? and(
              gt(bookings.endsAt, now),
              or(
                eq(bookings.status, "confirmed"),
                and(
                  eq(bookings.status, "pending"),
                  sql`${pendingExpirySql(pendingHours)} > ${now.toISOString()}::timestamptz`,
                ),
              ),
            )
          : undefined,
        query.view === "past"
          ? sql`${bookings.endsAt} <= ${now.toISOString()}::timestamptz`
          : undefined,
        after
          ? upcoming
            ? sql`(${bookings.startsAt},${bookings.id}) > (${after[0]}::timestamptz,${after[1]}::uuid)`
            : sql`(${bookings.startsAt},${bookings.id}) < (${after[0]}::timestamptz,${after[1]}::uuid)`
          : undefined,
      ),
    )
    .orderBy(
      upcoming ? asc(bookings.startsAt) : desc(bookings.startsAt),
      upcoming ? asc(bookings.id) : desc(bookings.id),
    )
    .limit(query.limit + 1);
}

export async function insertBooking(tx: DbExecutor, input: NewBooking) {
  const [row] = await tx.insert(bookings).values(input).returning();
  if (!row) throw new Error("Booking insert returned no row");
  return row;
}

export async function updateBooking(
  tx: DbExecutor,
  id: string,
  patch: Pick<
    NewBooking,
    "status" | "cancelledAt" | "cancelledByUserId" | "cancellationReason"
  >,
) {
  const [row] = await tx
    .update(bookings)
    .set(patch)
    .where(eq(bookings.id, id))
    .returning();
  if (!row) throw new Error("Booking update returned no row");
  return row;
}

export function expiredBookings(
  tx: DbExecutor,
  now: Date,
  hours: number,
  options: { limit: number; professionalId?: string; from?: Date; to?: Date },
) {
  const deadline = pendingExpirySql(hours);
  return tx
    .select()
    .from(bookings)
    .where(
      and(
        eq(bookings.status, "pending"),
        or(
          lte(bookings.pendingExpiresAt, now),
          and(
            isNull(bookings.pendingExpiresAt),
            sql`${deadline} <= ${now.toISOString()}::timestamptz`,
          ),
        ),
        options.professionalId
          ? eq(bookings.professionalId, options.professionalId)
          : undefined,
        options.from
          ? and(
              gt(bookings.endsAt, options.from),
              gte(
                bookings.startsAt,
                new Date(options.from.getTime() - 12 * 3_600_000),
              ),
            )
          : undefined,
        options.to ? lt(bookings.startsAt, options.to) : undefined,
      ),
    )
    .orderBy(asc(bookings.pendingExpiresAt), asc(bookings.id))
    .limit(options.limit)
    .for("update", options.professionalId ? {} : { skipLocked: true });
}

export async function insertHistory(
  tx: DbExecutor,
  entry: typeof bookingStatusHistory.$inferInsert,
) {
  await tx.insert(bookingStatusHistory).values({
    ...entry,
    createdAt: sql`clock_timestamp()`,
  });
}

export function bookingHistory(db: DbExecutor, bookingId: string) {
  return db
    .select()
    .from(bookingStatusHistory)
    .where(eq(bookingStatusHistory.bookingId, bookingId))
    .orderBy(asc(bookingStatusHistory.createdAt), asc(bookingStatusHistory.id));
}

export function bookingImages(db: DbExecutor, bookingId: string) {
  return db
    .select()
    .from(bookingReferences)
    .where(eq(bookingReferences.bookingId, bookingId))
    .orderBy(asc(bookingReferences.position));
}

export async function insertBookingImages(
  tx: DbExecutor,
  rows: (typeof bookingReferences.$inferInsert)[],
) {
  if (rows.length) await tx.insert(bookingReferences).values(rows);
}

export function lockReferenceImages(tx: DbExecutor, ids: string[]) {
  return tx
    .select({
      id: mediaAssets.id,
      ownerId: mediaAssets.ownerId,
      status: mediaAssets.status,
      purpose: mediaAssets.purpose,
      visibility: mediaAssets.visibility,
    })
    .from(mediaAssets)
    .where(inArray(mediaAssets.id, ids))
    .orderBy(asc(mediaAssets.id))
    .for("share");
}

export async function findReferenceLook(
  db: DbExecutor,
  publicId: string,
  serviceId: string | undefined,
  lock: boolean,
) {
  const query = db
    .select({
      id: looks.id,
      title: looks.title,
      worldId: looks.worldId,
      professionalId: looks.professionalId,
      ownerId: professionalProfiles.userId,
    })
    .from(looks)
    .innerJoin(beautyWorlds, eq(beautyWorlds.id, looks.worldId))
    .innerJoin(
      professionalProfiles,
      eq(professionalProfiles.id, looks.professionalId),
    )
    .innerJoin(users, eq(users.id, professionalProfiles.userId))
    .where(
      and(
        eq(looks.publicId, publicId),
        eq(looks.status, "published"),
        eq(beautyWorlds.contentEnabled, true),
        eq(professionalProfiles.isPublic, true),
        eq(users.status, "active"),
        eq(users.role, "PROFESSIONAL"),
        serviceId
          ? sql`EXISTS (SELECT 1 FROM ${lookServices} WHERE ${lookServices.lookId} = ${looks.id} AND ${lookServices.serviceId} = ${serviceId})`
          : undefined,
      ),
    )
    .limit(1);
  const [look] = await (lock ? query.for("share", { of: looks }) : query);
  if (!look) return;
  const [image] = await db
    .select({ id: lookMedia.mediaId })
    .from(lookMedia)
    .innerJoin(mediaAssets, eq(mediaAssets.id, lookMedia.mediaId))
    .where(
      and(
        eq(lookMedia.lookId, look.id),
        publicPortfolioMediaFilter(look.ownerId),
      ),
    )
    .orderBy(asc(lookMedia.position))
    .limit(1);
  return image ? { ...look, mediaId: image.id } : undefined;
}
