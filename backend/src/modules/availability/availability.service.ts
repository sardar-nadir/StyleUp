import "server-only";

import { z } from "zod";

import { getDb } from "@/infrastructure/db/client";
import { classifyDbError } from "@/infrastructure/db/errors";
import type { DbExecutor } from "@/infrastructure/db/types";
import { recordAudit } from "@/modules/audit/audit.service";
import type { AuthUser } from "@/modules/auth/authorization";
import {
  requireScheduleLocations,
  requireProfessionalProfile,
} from "@/modules/professionals/professional-access.service";
import {
  buildPage,
  decodeCursor,
  encodeCursor,
  paginationQuerySchema,
} from "@/server/http/pagination";
import { ConflictError, NotFoundError, ValidationError } from "@/shared/errors";

import { exceptionWallTimes } from "./availability-time";
import {
  deleteException,
  findException,
  hasContradictoryException,
  insertException,
  listExceptions,
  listWorkingHours,
  replaceWorkingHours,
  updateException,
  type ExceptionRow,
  type ExceptionValues,
} from "./availability.repository";
import type {
  UpdateExceptionInput,
  WorkingInterval,
} from "./availability.schemas";

export {
  listWorkingHours as listRecurringRules,
  listExceptions as listExceptionRules,
} from "./availability.repository";
export { resolveAvailabilityOverride } from "./availability-time";

export const exceptionQuerySchema = paginationQuerySchema
  .extend({
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    locationId: z.uuid().optional(),
  })
  .strict()
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    path: ["to"],
    message: "Range end must be on or after range start",
  });

function hoursDto(
  rows: Awaited<ReturnType<typeof listWorkingHours>>,
  timezone: string,
) {
  return {
    timezone,
    intervals: rows.map(({ locationId, dayOfWeek, startTime, endTime }) => ({
      locationId,
      dayOfWeek,
      startTime,
      endTime,
    })),
  };
}

export async function getMyWorkingHours(user: AuthUser) {
  const db = getDb();
  const { id, timezone } = await requireProfessionalProfile(db, user.id);
  return hoursDto(await listWorkingHours(db, id), timezone);
}

export async function replaceMyWorkingHours(
  user: AuthUser,
  intervals: WorkingInterval[],
  requestId: string,
) {
  try {
    return await getDb().transaction(async (tx) => {
      const { id, timezone } = await requireProfessionalProfile(tx, user.id, {
        forUpdate: true,
      });
      const locationIds = [
        ...new Set(
          intervals.flatMap(({ locationId }) =>
            locationId ? [locationId] : [],
          ),
        ),
      ];
      await requireScheduleLocations(tx, id, locationIds);
      const global = intervals.filter(({ locationId }) => locationId === null);
      const overlap = intervals.some(
        (local) =>
          local.locationId !== null &&
          global.some(
            (rule) =>
              rule.dayOfWeek === local.dayOfWeek &&
              rule.startTime < local.endTime &&
              local.startTime < rule.endTime,
          ),
      );
      if (overlap)
        throw new ConflictError(
          "Professional-wide and location-specific working hours overlap",
        );
      const { previousCount, rows } = await replaceWorkingHours(
        tx,
        id,
        intervals,
      );
      await recordAudit(tx, {
        action: "working_hours.replaced",
        actorUserId: user.id,
        actorRole: user.role,
        resourceType: "working_hours",
        resourceId: id,
        requestId,
        metadata: {
          previousIntervals: previousCount,
          intervals: rows.length,
          locations: locationIds.length,
        },
      });
      return hoursDto(rows, timezone);
    });
  } catch (error) {
    if (classifyDbError(error).constraint === "working_hours_no_overlap") {
      throw new ConflictError(
        "Working hours overlap for this location and day",
      );
    }
    throw error;
  }
}

function exceptionDto(row: ExceptionRow, timezone: string) {
  const {
    id,
    locationId,
    date,
    type,
    startTime,
    endTime,
    reason,
    createdAt,
    updatedAt,
  } = row;
  return {
    id,
    locationId,
    date,
    type,
    startTime,
    endTime,
    reason,
    timezone,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

export async function listMyExceptions(
  user: AuthUser,
  query: z.output<typeof exceptionQuerySchema>,
) {
  const db = getDb();
  const { id, timezone } = await requireProfessionalProfile(db, user.id);
  if (query.locationId) {
    await requireScheduleLocations(db, id, [query.locationId], {
      active: false,
    });
  }
  const after = query.cursor
    ? decodeCursor(query.cursor, z.tuple([z.iso.date(), z.uuid()]))
    : undefined;
  const rows = await listExceptions(db, id, {
    ...query,
    after,
    limit: query.limit + 1,
  });
  const page = buildPage(rows, query.limit, (row) =>
    encodeCursor([row.date, row.id]),
  );
  return {
    items: page.items.map((row) => exceptionDto(row, timezone)),
    nextCursor: page.nextCursor,
  };
}

async function validateException(
  tx: DbExecutor,
  professionalId: string,
  timezone: string,
  input: UpdateExceptionInput,
  current?: ExceptionRow,
): Promise<ExceptionValues> {
  const date = input.date ?? current?.date;
  const type = input.type ?? current?.type;
  if (!date || !type) throw new Error("exception date and type are required");
  const locationId =
    input.locationId === undefined
      ? (current?.locationId ?? null)
      : input.locationId;
  let startTime = current?.startTime ?? null;
  let endTime = current?.endTime ?? null;
  if (input.startAt && input.endAt) {
    ({ startTime, endTime } = exceptionWallTimes(
      date,
      input.startAt,
      input.endAt,
      timezone,
    ));
  } else if (input.startAt === null) {
    startTime = endTime = null;
  } else if (current && date !== current.date && startTime !== null) {
    throw new ValidationError([
      {
        path: "startAt",
        message:
          "Provide new timestamps when moving a timed exception to another date",
      },
    ]);
  }
  if (type === "available" && startTime === null) {
    throw new ValidationError([
      {
        path: "startAt",
        message: "Extra availability requires start and end timestamps",
      },
    ]);
  }
  if (locationId)
    await requireScheduleLocations(tx, professionalId, [locationId]);
  const reason =
    input.reason === undefined ? (current?.reason ?? null) : input.reason;
  const values = { date, type, locationId, startTime, endTime, reason };
  if (
    await hasContradictoryException(tx, professionalId, values, current?.id)
  ) {
    throw new ConflictError(
      "Availability and unavailability overlap in the same scope",
    );
  }
  return values;
}

async function auditException(
  tx: DbExecutor,
  user: AuthUser,
  requestId: string,
  row: ExceptionRow,
  action: "created" | "updated" | "deleted",
) {
  await recordAudit(tx, {
    action: `availability_exception.${action}`,
    actorUserId: user.id,
    actorRole: user.role,
    resourceType: "availability_exception",
    resourceId: row.id,
    requestId,
    metadata: {
      date: row.date,
      type: row.type,
      locationId: row.locationId,
      startTime: row.startTime,
      endTime: row.endTime,
    },
  });
}

export async function saveMyException(
  user: AuthUser,
  input: UpdateExceptionInput,
  requestId: string,
  exceptionId?: string,
) {
  return getDb().transaction(async (tx) => {
    const { id, timezone } = await requireProfessionalProfile(tx, user.id, {
      forUpdate: true,
    });
    const current = exceptionId
      ? await findException(tx, id, exceptionId)
      : undefined;
    if (exceptionId && !current) throw new NotFoundError();
    const values = await validateException(tx, id, timezone, input, current);
    const row = exceptionId
      ? await updateException(tx, id, exceptionId, values)
      : await insertException(tx, id, values);
    if (!row) throw new NotFoundError();
    await auditException(
      tx,
      user,
      requestId,
      row,
      exceptionId ? "updated" : "created",
    );
    return exceptionDto(row, timezone);
  });
}

export async function deleteMyException(
  user: AuthUser,
  exceptionId: string,
  requestId: string,
) {
  await getDb().transaction(async (tx) => {
    const { id } = await requireProfessionalProfile(tx, user.id, {
      forUpdate: true,
    });
    const row = await deleteException(tx, id, exceptionId);
    if (!row) throw new NotFoundError();
    await auditException(tx, user, requestId, row, "deleted");
  });
}
