import "server-only";

import { desc, eq, sql } from "drizzle-orm";

import { beautyWorlds, worldWaitlistEmails } from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";

export async function insertWaitlistEmail(
  db: DbExecutor,
  worldId: string,
  email: string,
) {
  await db
    .insert(worldWaitlistEmails)
    .values({ worldId, email })
    .onConflictDoNothing({
      target: [worldWaitlistEmails.worldId, worldWaitlistEmails.email],
    });
}

export async function listWaitlistEmails(
  db: DbExecutor,
  limit: number,
  cursor?: { time: Date; id: string },
) {
  const entries = worldWaitlistEmails;
  return db
    .select({
      id: entries.id,
      email: entries.email,
      joinedAt: entries.createdAt,
      world: { slug: beautyWorlds.slug, name: beautyWorlds.name },
    })
    .from(entries)
    .innerJoin(beautyWorlds, eq(beautyWorlds.id, entries.worldId))
    .where(
      cursor
        ? sql`(${entries.createdAt}, ${entries.id}) < (${cursor.time.toISOString()}::timestamptz, ${cursor.id}::uuid)`
        : undefined,
    )
    .orderBy(desc(entries.createdAt), desc(entries.id))
    .limit(limit);
}
