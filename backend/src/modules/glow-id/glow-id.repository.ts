import "server-only";

import { and, eq, inArray } from "drizzle-orm";

import {
  glowIds,
  professionalProfiles,
  users,
} from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";

export async function findGlowIdByUserId(
  db: DbExecutor,
  userId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ glowId: glowIds.glowId })
    .from(glowIds)
    .where(eq(glowIds.userId, userId))
    .limit(1);
  return row?.glowId ?? null;
}

/**
 * Inserts only if neither the user nor the value is taken. Returns whether the
 * row was inserted; the caller tells "user already has one" from "value
 * collided" by reading again.
 */
export async function insertGlowIdIfFree(
  db: DbExecutor,
  userId: string,
  glowId: string,
): Promise<boolean> {
  const inserted = await db
    .insert(glowIds)
    .values({ userId, glowId })
    .onConflictDoNothing()
    .returning({ id: glowIds.id });
  return inserted.length > 0;
}

/** The owner of a GlowID, only while their account is active. */
export async function findActiveOwner(db: DbExecutor, glowId: string) {
  const [row] = await db
    .select({
      userId: glowIds.userId,
      role: users.role,
      glowId: glowIds.glowId,
    })
    .from(glowIds)
    .innerJoin(users, eq(users.id, glowIds.userId))
    .where(and(eq(glowIds.glowId, glowId), eq(users.status, "active")))
    .limit(1);
  return row ?? null;
}

/** Legacy professional slugs also resolve in discovery. Keep those links unambiguous. */
export async function findTakenGlowIds(db: DbExecutor, candidates: string[]) {
  const ids = await db
    .select({ value: glowIds.glowId })
    .from(glowIds)
    .where(inArray(glowIds.glowId, candidates));
  const aliases = await db
    .select({ value: professionalProfiles.slug })
    .from(professionalProfiles)
    .where(inArray(professionalProfiles.slug, candidates));
  return new Set([...ids, ...aliases].map(({ value }) => value));
}
