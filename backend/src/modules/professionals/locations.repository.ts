import "server-only";

import { and, asc, desc, eq, ne, sql } from "drizzle-orm";

import {
  professionalLocations,
  professionalProfiles,
} from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";

export type LocationRow = typeof professionalLocations.$inferSelect;
type LocationValues = typeof professionalLocations.$inferInsert;

/**
 * Serialises every location write of one professional (primary switching and
 * the location cap), so concurrent requests cannot interleave. Must run inside
 * a transaction.
 */
export async function lockProfessional(
  tx: DbExecutor,
  professionalId: string,
): Promise<void> {
  await tx
    .select({ id: professionalProfiles.id })
    .from(professionalProfiles)
    .where(eq(professionalProfiles.id, professionalId))
    .for("update");
}

export function listLocations(db: DbExecutor, professionalId: string) {
  return db
    .select()
    .from(professionalLocations)
    .where(eq(professionalLocations.professionalId, professionalId))
    .orderBy(
      desc(professionalLocations.isActive),
      desc(professionalLocations.isPrimary),
      asc(professionalLocations.createdAt),
      asc(professionalLocations.id),
    );
}

export function listActiveLocations(db: DbExecutor, professionalId: string) {
  return db
    .select()
    .from(professionalLocations)
    .where(
      and(
        eq(professionalLocations.professionalId, professionalId),
        eq(professionalLocations.isActive, true),
      ),
    )
    .orderBy(
      desc(professionalLocations.isPrimary),
      asc(professionalLocations.createdAt),
      asc(professionalLocations.id),
    );
}

/** Scoped by owner: another professional's id is simply not found. */
export async function findLocation(
  db: DbExecutor,
  professionalId: string,
  id: string,
): Promise<LocationRow | null> {
  const [row] = await db
    .select()
    .from(professionalLocations)
    .where(
      and(
        eq(professionalLocations.id, id),
        eq(professionalLocations.professionalId, professionalId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function countLocations(
  db: DbExecutor,
  professionalId: string,
): Promise<{ total: number; active: number }> {
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`(count(*) filter (where ${professionalLocations.isActive}))::int`,
    })
    .from(professionalLocations)
    .where(eq(professionalLocations.professionalId, professionalId));
  return { total: row?.total ?? 0, active: row?.active ?? 0 };
}

export async function insertLocation(
  db: DbExecutor,
  values: LocationValues,
): Promise<LocationRow> {
  const [row] = await db
    .insert(professionalLocations)
    .values(values)
    .returning();
  if (!row) throw new Error("location insert returned no row");
  return row;
}

export async function updateLocation(
  db: DbExecutor,
  professionalId: string,
  id: string,
  patch: Partial<
    Omit<LocationValues, "id" | "professionalId" | "createdAt" | "updatedAt">
  >,
): Promise<LocationRow | null> {
  const [row] = await db
    .update(professionalLocations)
    .set(patch)
    .where(
      and(
        eq(professionalLocations.id, id),
        eq(professionalLocations.professionalId, professionalId),
      ),
    )
    .returning();
  return row ?? null;
}

/** Clears the primary flag on every other location of the professional. */
export async function clearPrimary(
  db: DbExecutor,
  professionalId: string,
  exceptId?: string,
): Promise<void> {
  await db
    .update(professionalLocations)
    .set({ isPrimary: false })
    .where(
      and(
        eq(professionalLocations.professionalId, professionalId),
        eq(professionalLocations.isPrimary, true),
        exceptId ? ne(professionalLocations.id, exceptId) : undefined,
      ),
    );
}

/** The oldest active non-primary location, to inherit the primary flag. */
export async function findSuccessorPrimary(
  db: DbExecutor,
  professionalId: string,
  exceptId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ id: professionalLocations.id })
    .from(professionalLocations)
    .where(
      and(
        eq(professionalLocations.professionalId, professionalId),
        eq(professionalLocations.isActive, true),
        ne(professionalLocations.id, exceptId),
      ),
    )
    .orderBy(
      asc(professionalLocations.createdAt),
      asc(professionalLocations.id),
    )
    .limit(1);
  return row?.id ?? null;
}
