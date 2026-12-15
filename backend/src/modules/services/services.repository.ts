import "server-only";

import { and, asc, eq, gt, getTableColumns } from "drizzle-orm";

import { beautyWorlds, services } from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";

type ServiceValues = typeof services.$inferInsert;
type ServicePatch = Partial<
  Pick<
    ServiceValues,
    | "name"
    | "description"
    | "priceMinor"
    | "currency"
    | "durationMinutes"
    | "isActive"
  >
>;

const selection = {
  ...getTableColumns(services),
  worldSlug: beautyWorlds.slug,
  worldName: beautyWorlds.name,
};

export async function findService(
  db: DbExecutor,
  professionalId: string,
  serviceId: string,
  publicOnly = false,
) {
  const [row] = await db
    .select(selection)
    .from(services)
    .innerJoin(beautyWorlds, eq(services.worldId, beautyWorlds.id))
    .where(
      and(
        eq(services.professionalId, professionalId),
        eq(services.id, serviceId),
        publicOnly
          ? and(
              eq(services.isActive, true),
              eq(beautyWorlds.bookingEnabled, true),
            )
          : undefined,
      ),
    )
    .limit(1);
  return row;
}

export function listServices(
  db: DbExecutor,
  professionalId: string,
  limit: number,
  afterId?: string,
  publicOnly = false,
) {
  return db
    .select(selection)
    .from(services)
    .innerJoin(beautyWorlds, eq(services.worldId, beautyWorlds.id))
    .where(
      and(
        eq(services.professionalId, professionalId),
        afterId ? gt(services.id, afterId) : undefined,
        publicOnly
          ? and(
              eq(services.isActive, true),
              eq(beautyWorlds.bookingEnabled, true),
            )
          : undefined,
      ),
    )
    .orderBy(asc(services.id))
    .limit(limit);
}

export type ServiceRow = Awaited<ReturnType<typeof listServices>>[number];

export async function insertService(db: DbExecutor, input: ServiceValues) {
  const [row] = await db.insert(services).values(input).returning();
  if (!row) throw new Error("service insert returned no row");
  return row;
}

export async function updateService(
  db: DbExecutor,
  professionalId: string,
  serviceId: string,
  patch: ServicePatch,
) {
  const [row] = await db
    .update(services)
    .set(patch)
    .where(
      and(
        eq(services.id, serviceId),
        eq(services.professionalId, professionalId),
      ),
    )
    .returning();
  return row;
}
