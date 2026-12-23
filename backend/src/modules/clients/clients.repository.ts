import "server-only";

import { and, asc, eq } from "drizzle-orm";

import {
  beautyWorlds,
  clientProfiles,
  clientWorlds,
  users,
} from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";

export type ClientProfileRow = typeof clientProfiles.$inferSelect;

export async function findClientProfile(
  db: DbExecutor,
  userId: string,
  lock = false,
): Promise<ClientProfileRow | null> {
  const query = db
    .select()
    .from(clientProfiles)
    .where(eq(clientProfiles.userId, userId))
    .limit(1);
  const [row] = await (lock ? query.for("update") : query);
  return row ?? null;
}

export async function insertClientProfileIfAbsent(
  db: DbExecutor,
  values: { userId: string; displayName: string },
): Promise<void> {
  await db.insert(clientProfiles).values(values).onConflictDoNothing();
}

export async function updateClientProfile(
  db: DbExecutor,
  userId: string,
  patch: Partial<
    Pick<
      ClientProfileRow,
      "displayName" | "bio" | "city" | "isPublic" | "avatarMediaId"
    >
  >,
): Promise<ClientProfileRow | null> {
  const [row] = await db
    .update(clientProfiles)
    .set(patch)
    .where(eq(clientProfiles.userId, userId))
    .returning();
  return row ?? null;
}

export async function listClientWorldSlugs(
  db: DbExecutor,
  clientId: string,
): Promise<string[]> {
  const rows = await db
    .select({ slug: beautyWorlds.slug })
    .from(clientWorlds)
    .innerJoin(beautyWorlds, eq(beautyWorlds.id, clientWorlds.worldId))
    .where(eq(clientWorlds.clientId, clientId))
    .orderBy(asc(beautyWorlds.sortOrder), asc(beautyWorlds.slug));
  return rows.map(({ slug }) => slug);
}

/** Replaces the client's worlds. Call inside a transaction. */
export async function replaceClientWorlds(
  db: DbExecutor,
  clientId: string,
  worldIds: string[],
): Promise<void> {
  await db.delete(clientWorlds).where(eq(clientWorlds.clientId, clientId));
  if (worldIds.length) {
    await db
      .insert(clientWorlds)
      .values(worldIds.map((worldId) => ({ clientId, worldId })));
  }
}

/** A public profile of an active account, or null. */
export async function findPublicClientProfile(db: DbExecutor, userId: string) {
  const [row] = await db
    .select({
      displayName: clientProfiles.displayName,
      bio: clientProfiles.bio,
      city: clientProfiles.city,
    })
    .from(clientProfiles)
    .innerJoin(users, eq(users.id, clientProfiles.userId))
    .where(
      and(
        eq(clientProfiles.userId, userId),
        eq(clientProfiles.isPublic, true),
        eq(users.status, "active"),
      ),
    )
    .limit(1);
  return row ?? null;
}
