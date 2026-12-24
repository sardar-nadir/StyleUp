import "server-only";

import { and, asc, eq, isNotNull, lte, sql } from "drizzle-orm";
import {
  mediaAssets,
  bookings,
  bookingReferences,
  lookMedia,
  mediaUsageCounters,
  professionalProfiles,
  users,
} from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";

export type MediaRow = typeof mediaAssets.$inferSelect;

export async function mediaHasBookingReference(
  db: DbExecutor,
  mediaId: string,
) {
  const [row] = await db
    .select({ id: bookingReferences.id })
    .from(bookingReferences)
    .where(eq(bookingReferences.mediaId, mediaId))
    .limit(1);
  return Boolean(row);
}

export async function mediaIsOnLook(db: DbExecutor, mediaId: string) {
  const [row] = await db
    .select({ id: lookMedia.mediaId })
    .from(lookMedia)
    .where(eq(lookMedia.mediaId, mediaId))
    .limit(1);
  return Boolean(row);
}

export async function bookingParticipantCanReadMedia(
  db: DbExecutor,
  bookingId: string,
  mediaId: string,
  actor: { id: string; role: string },
) {
  const [row] = await db
    .select({ id: bookingReferences.id })
    .from(bookingReferences)
    .innerJoin(bookings, eq(bookings.id, bookingReferences.bookingId))
    .innerJoin(
      professionalProfiles,
      eq(professionalProfiles.id, bookings.professionalId),
    )
    .where(
      and(
        eq(bookings.id, bookingId),
        eq(bookingReferences.mediaId, mediaId),
        actor.role === "CLIENT"
          ? eq(bookings.clientUserId, actor.id)
          : eq(professionalProfiles.userId, actor.id),
      ),
    )
    .limit(1);
  return Boolean(row);
}
type NewMedia = typeof mediaAssets.$inferInsert;

/** Reservations and monthly paid-operation counters share this cross-instance lock. */
export async function lockMediaBudget(tx: DbExecutor) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(842107301)`);
}

export async function storageUsage(
  tx: DbExecutor,
  ownerId: string,
  today: Date,
) {
  const bytes = sql`COALESCE(reserved_bytes, CASE WHEN status <> 'deleted' THEN size_bytes ELSE 0 END)`;
  const {
    rows: [row],
  } = await tx.execute<{
    total: string;
    owner_total: string;
    today: number;
  }>(sql`
    SELECT COALESCE(sum(${bytes}), 0)::text AS total,
      COALESCE(sum(${bytes}) FILTER (WHERE owner_id = ${ownerId}), 0)::text AS owner_total,
      count(*) FILTER (WHERE owner_id = ${ownerId} AND purpose IS NOT NULL AND created_at >= ${today.toISOString()}::timestamptz)::int AS today
    FROM media_assets
  `);
  if (!row) throw new Error("media budget query did not return a row");
  return {
    total: Number(row.total),
    owner: Number(row.owner_total),
    today: row.today,
  };
}

export async function getCounter(tx: DbExecutor, key: string) {
  const [row] = await tx
    .select({ count: mediaUsageCounters.count })
    .from(mediaUsageCounters)
    .where(eq(mediaUsageCounters.key, key));
  return row?.count ?? 0;
}

export async function addCounter(tx: DbExecutor, key: string, count: number) {
  if (!count) return;
  await tx
    .insert(mediaUsageCounters)
    .values({ key, count })
    .onConflictDoUpdate({
      target: mediaUsageCounters.key,
      set: {
        count: sql`${mediaUsageCounters.count} + ${count}`,
      },
    });
}

export async function insertMedia(tx: DbExecutor, input: NewMedia) {
  const [row] = await tx.insert(mediaAssets).values(input).returning();
  if (!row) throw new Error("media insert did not return a row");
  return row;
}

export async function findMedia(db: DbExecutor, id: string, lock = false) {
  const query = db
    .select()
    .from(mediaAssets)
    .where(and(eq(mediaAssets.id, id), isNotNull(mediaAssets.purpose)))
    .limit(1);
  const [row] = await (lock ? query.for("update") : query);
  return row;
}

export async function updateMedia(
  tx: DbExecutor,
  id: string,
  patch: Partial<Omit<NewMedia, "id" | "ownerId" | "storageKey" | "purpose">>,
) {
  const [row] = await tx
    .update(mediaAssets)
    .set(patch)
    .where(eq(mediaAssets.id, id))
    .returning();
  if (!row) throw new Error("media update did not return a row");
  return row;
}

export async function ownerHasPublicProfile(db: DbExecutor, ownerId: string) {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .innerJoin(professionalProfiles, eq(professionalProfiles.userId, users.id))
    .where(
      and(
        eq(users.id, ownerId),
        eq(users.status, "active"),
        eq(users.role, "PROFESSIONAL"),
        eq(professionalProfiles.isPublic, true),
      ),
    );
  return Boolean(row);
}

export function dueMedia(db: DbExecutor, now: Date, limit: number) {
  return db
    .select({ id: mediaAssets.id })
    .from(mediaAssets)
    .where(lte(mediaAssets.cleanupAfter, now))
    .orderBy(asc(mediaAssets.cleanupAfter), asc(mediaAssets.id))
    .limit(limit);
}
