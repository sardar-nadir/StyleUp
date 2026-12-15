import "server-only";

import { asc, eq } from "drizzle-orm";

import { beautyWorlds } from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";

const columns = {
  id: beautyWorlds.id,
  slug: beautyWorlds.slug,
  name: beautyWorlds.name,
  description: beautyWorlds.description,
  sortOrder: beautyWorlds.sortOrder,
  bookingEnabled: beautyWorlds.bookingEnabled,
  contentEnabled: beautyWorlds.contentEnabled,
  waitlistEnabled: beautyWorlds.waitlistEnabled,
};

export type WorldRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  sortOrder: number;
  bookingEnabled: boolean;
  contentEnabled: boolean;
  waitlistEnabled: boolean;
};

export function listWorlds(db: DbExecutor): Promise<WorldRow[]> {
  return db
    .select(columns)
    .from(beautyWorlds)
    .orderBy(asc(beautyWorlds.sortOrder), asc(beautyWorlds.slug));
}

export async function findWorldBySlug(
  db: DbExecutor,
  slug: string,
): Promise<WorldRow | null> {
  const [row] = await db
    .select(columns)
    .from(beautyWorlds)
    .where(eq(beautyWorlds.slug, slug))
    .limit(1);
  return row ?? null;
}
