import "server-only";

import { and, eq } from "drizzle-orm";

import { clientProfiles, users } from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";

export type ClientProfileRow = typeof clientProfiles.$inferSelect;

export async function findClientProfile(
  db: DbExecutor,
  userId: string,
): Promise<ClientProfileRow | null> {
  const [row] = await db
    .select()
    .from(clientProfiles)
    .where(eq(clientProfiles.userId, userId))
    .limit(1);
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
    Pick<ClientProfileRow, "displayName" | "bio" | "city" | "isPublic">
  >,
): Promise<ClientProfileRow | null> {
  const [row] = await db
    .update(clientProfiles)
    .set(patch)
    .where(eq(clientProfiles.userId, userId))
    .returning();
  return row ?? null;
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
