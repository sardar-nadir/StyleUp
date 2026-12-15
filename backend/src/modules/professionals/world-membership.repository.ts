import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { beautyWorlds, professionalWorlds } from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";

const columns = {
  id: beautyWorlds.id,
  slug: beautyWorlds.slug,
  name: beautyWorlds.name,
  bookingEnabled: beautyWorlds.bookingEnabled,
  contentEnabled: beautyWorlds.contentEnabled,
  joinedAt: professionalWorlds.createdAt,
};

/** Idempotent via the composite primary key. True when this call created it. */
export async function insertMembership(
  db: DbExecutor,
  professionalId: string,
  worldId: string,
): Promise<boolean> {
  const rows = await db
    .insert(professionalWorlds)
    .values({ professionalId, worldId })
    .onConflictDoNothing()
    .returning({ worldId: professionalWorlds.worldId });
  return rows.length > 0;
}

export function listMemberships(db: DbExecutor, professionalId: string) {
  return db
    .select(columns)
    .from(professionalWorlds)
    .innerJoin(beautyWorlds, eq(beautyWorlds.id, professionalWorlds.worldId))
    .where(eq(professionalWorlds.professionalId, professionalId))
    .orderBy(asc(beautyWorlds.sortOrder), asc(beautyWorlds.slug));
}

export async function findMembership(
  db: DbExecutor,
  professionalId: string,
  worldId: string,
) {
  const [row] = await db
    .select(columns)
    .from(professionalWorlds)
    .innerJoin(beautyWorlds, eq(beautyWorlds.id, professionalWorlds.worldId))
    .where(
      and(
        eq(professionalWorlds.professionalId, professionalId),
        eq(professionalWorlds.worldId, worldId),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** Only the caller's own membership; the composite FKs from services/looks restrict it. */
export async function deleteMembership(
  db: DbExecutor,
  professionalId: string,
  worldId: string,
): Promise<boolean> {
  const rows = await db
    .delete(professionalWorlds)
    .where(
      and(
        eq(professionalWorlds.professionalId, professionalId),
        eq(professionalWorlds.worldId, worldId),
      ),
    )
    .returning({ worldId: professionalWorlds.worldId });
  return rows.length > 0;
}
