import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { beautyWorlds, worldWaitlist } from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";

export type WaitlistType = "client" | "professional";

const columns = {
  slug: beautyWorlds.slug,
  name: beautyWorlds.name,
  participantType: worldWaitlist.participantType,
  joinedAt: worldWaitlist.createdAt,
};

/**
 * Idempotent by construction: the unique key decides, never a prior SELECT.
 * Returns whether this call created the row.
 */
export async function insertWaitlistEntry(
  db: DbExecutor,
  entry: { worldId: string; userId: string; participantType: WaitlistType },
): Promise<boolean> {
  const rows = await db
    .insert(worldWaitlist)
    .values(entry)
    .onConflictDoNothing({
      target: [
        worldWaitlist.userId,
        worldWaitlist.worldId,
        worldWaitlist.participantType,
      ],
    })
    .returning({ id: worldWaitlist.id });
  return rows.length > 0;
}

export async function findEntry(
  db: DbExecutor,
  where: { worldId: string; userId: string; participantType: WaitlistType },
) {
  const [row] = await db
    .select(columns)
    .from(worldWaitlist)
    .innerJoin(beautyWorlds, eq(beautyWorlds.id, worldWaitlist.worldId))
    .where(
      and(
        eq(worldWaitlist.userId, where.userId),
        eq(worldWaitlist.worldId, where.worldId),
        eq(worldWaitlist.participantType, where.participantType),
      ),
    )
    .limit(1);
  return row ?? null;
}

export function listEntries(db: DbExecutor, userId: string) {
  return db
    .select(columns)
    .from(worldWaitlist)
    .innerJoin(beautyWorlds, eq(beautyWorlds.id, worldWaitlist.worldId))
    .where(eq(worldWaitlist.userId, userId))
    .orderBy(asc(beautyWorlds.sortOrder), asc(worldWaitlist.participantType));
}

/** Only ever the caller's own row (user id comes from the session). */
export async function deleteEntry(
  db: DbExecutor,
  where: { worldId: string; userId: string; participantType: WaitlistType },
): Promise<boolean> {
  const rows = await db
    .delete(worldWaitlist)
    .where(
      and(
        eq(worldWaitlist.userId, where.userId),
        eq(worldWaitlist.worldId, where.worldId),
        eq(worldWaitlist.participantType, where.participantType),
      ),
    )
    .returning({ id: worldWaitlist.id });
  return rows.length > 0;
}
