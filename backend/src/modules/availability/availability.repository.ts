import "server-only";

import { and, asc, eq, gt, gte, isNull, lt, lte, ne, or } from "drizzle-orm";

import {
  availabilityExceptions as exceptions,
  workingHours,
} from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";

type NewHours = typeof workingHours.$inferInsert;
type NewException = typeof exceptions.$inferInsert;
export type ExceptionValues = Required<
  Pick<
    NewException,
    "locationId" | "date" | "type" | "startTime" | "endTime" | "reason"
  >
>;
export type ExceptionRow = typeof exceptions.$inferSelect;

/** A location's recurring rules include the professional-wide intervals. */
export function listWorkingHours(
  db: DbExecutor,
  professionalId: string,
  locationId?: string,
) {
  return db
    .select()
    .from(workingHours)
    .where(
      and(
        eq(workingHours.professionalId, professionalId),
        locationId
          ? or(
              isNull(workingHours.locationId),
              eq(workingHours.locationId, locationId),
            )
          : undefined,
      ),
    )
    .orderBy(
      asc(workingHours.dayOfWeek),
      asc(workingHours.startTime),
      asc(workingHours.locationId),
      asc(workingHours.id),
    );
}

export async function replaceWorkingHours(
  db: DbExecutor,
  professionalId: string,
  intervals: Omit<NewHours, "professionalId">[],
) {
  const previous = await db
    .delete(workingHours)
    .where(eq(workingHours.professionalId, professionalId))
    .returning({ id: workingHours.id });
  if (intervals.length) {
    await db
      .insert(workingHours)
      .values(intervals.map((row) => ({ ...row, professionalId })));
  }
  return {
    previousCount: previous.length,
    rows: await listWorkingHours(db, professionalId),
  };
}

export function listExceptions(
  db: DbExecutor,
  professionalId: string,
  query: {
    from?: string;
    to?: string;
    locationId?: string;
    limit: number;
    after?: [string, string];
  },
) {
  const { from, to, locationId, limit, after } = query;
  return db
    .select()
    .from(exceptions)
    .where(
      and(
        eq(exceptions.professionalId, professionalId),
        from ? gte(exceptions.date, from) : undefined,
        to ? lte(exceptions.date, to) : undefined,
        locationId
          ? or(
              isNull(exceptions.locationId),
              eq(exceptions.locationId, locationId),
            )
          : undefined,
        after
          ? or(
              gt(exceptions.date, after[0]),
              and(eq(exceptions.date, after[0]), gt(exceptions.id, after[1])),
            )
          : undefined,
      ),
    )
    .orderBy(asc(exceptions.date), asc(exceptions.id))
    .limit(limit);
}

export async function findException(
  db: DbExecutor,
  professionalId: string,
  exceptionId: string,
) {
  const [row] = await db
    .select()
    .from(exceptions)
    .where(
      and(
        eq(exceptions.professionalId, professionalId),
        eq(exceptions.id, exceptionId),
      ),
    )
    .limit(1);
  return row;
}

/** Called under the owner's profile lock to serialize overlapping exception writes. */
export async function hasContradictoryException(
  db: DbExecutor,
  professionalId: string,
  input: ExceptionValues,
  ignoreId?: string,
) {
  const [row] = await db
    .select({ id: exceptions.id })
    .from(exceptions)
    .where(
      and(
        eq(exceptions.professionalId, professionalId),
        eq(exceptions.date, input.date),
        input.locationId
          ? eq(exceptions.locationId, input.locationId)
          : isNull(exceptions.locationId),
        ne(exceptions.type, input.type),
        input.startTime !== null && input.endTime !== null
          ? or(
              isNull(exceptions.startTime),
              and(
                lt(exceptions.startTime, input.endTime),
                gt(exceptions.endTime, input.startTime),
              ),
            )
          : undefined,
        ignoreId ? ne(exceptions.id, ignoreId) : undefined,
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function insertException(
  db: DbExecutor,
  professionalId: string,
  input: ExceptionValues,
) {
  const [row] = await db
    .insert(exceptions)
    .values({ ...input, professionalId })
    .returning();
  if (!row) throw new Error("exception insert returned no row");
  return row;
}

export async function updateException(
  db: DbExecutor,
  professionalId: string,
  exceptionId: string,
  input: ExceptionValues,
) {
  const [row] = await db
    .update(exceptions)
    .set(input)
    .where(
      and(
        eq(exceptions.professionalId, professionalId),
        eq(exceptions.id, exceptionId),
      ),
    )
    .returning();
  return row;
}

export async function deleteException(
  db: DbExecutor,
  professionalId: string,
  exceptionId: string,
) {
  const [row] = await db
    .delete(exceptions)
    .where(
      and(
        eq(exceptions.professionalId, professionalId),
        eq(exceptions.id, exceptionId),
      ),
    )
    .returning();
  return row;
}
