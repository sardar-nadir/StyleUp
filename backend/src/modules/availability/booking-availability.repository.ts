import "server-only";

import { publicRoleVerificationFilter } from "@/modules/auth/email-verification-policy";

import {
  and,
  asc,
  eq,
  gt,
  gte,
  inArray,
  lt,
  lte,
  or,
  sql,
  type SQLWrapper,
} from "drizzle-orm";

import {
  availabilityExceptions,
  beautyWorlds,
  bookings,
  glowIds,
  professionalLocations,
  professionalProfiles,
  professionalWorlds,
  services,
  users,
  workingHours,
} from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";
import { pendingExpirySql } from "@/modules/bookings/booking-expiry";
import { DAY } from "./slots";

export function hasWorkingHoursAtLocation(
  professionalId: SQLWrapper,
  locationId: SQLWrapper,
) {
  return sql`EXISTS (
    SELECT 1 FROM ${workingHours}
    WHERE ${workingHours.professionalId} = ${professionalId}
      AND (${workingHours.locationId} IS NULL OR ${workingHours.locationId} = ${locationId})
  )`;
}

export function listBookableTargets(
  db: DbExecutor,
  professionalIds: string[],
  options: {
    serviceIds?: string[];
    locationId?: string;
    locationIds?: string[];
    requireWeeklyHours?: boolean;
    limit: number;
  },
) {
  return db
    .select({
      professionalId: services.professionalId,
      ownerId: professionalProfiles.userId,
      timezone: professionalProfiles.timezone,
      displayName: professionalProfiles.displayName,
      glowId: glowIds.glowId,
      slug: professionalProfiles.slug,
      serviceId: services.id,
      name: services.name,
      priceMinor: services.priceMinor,
      currency: services.currency,
      durationMinutes: services.durationMinutes,
      worldId: beautyWorlds.id,
      world: beautyWorlds.slug,
      location: {
        id: professionalLocations.id,
        label: professionalLocations.label,
        city: professionalLocations.city,
        region: professionalLocations.region,
        countryCode: professionalLocations.countryCode,
        addressLine1: professionalLocations.addressLine1,
        addressLine2: professionalLocations.addressLine2,
        postalCode: professionalLocations.postalCode,
      },
    })
    .from(services)
    .innerJoin(beautyWorlds, eq(beautyWorlds.id, services.worldId))
    .innerJoin(
      professionalProfiles,
      eq(professionalProfiles.id, services.professionalId),
    )
    .innerJoin(users, eq(users.id, professionalProfiles.userId))
    .innerJoin(glowIds, eq(glowIds.userId, users.id))
    .innerJoin(
      professionalWorlds,
      and(
        eq(professionalWorlds.professionalId, services.professionalId),
        eq(professionalWorlds.worldId, services.worldId),
      ),
    )
    .innerJoin(
      professionalLocations,
      eq(professionalLocations.professionalId, services.professionalId),
    )
    .where(
      and(
        inArray(services.professionalId, professionalIds),
        options.serviceIds
          ? inArray(services.id, options.serviceIds)
          : undefined,
        options.locationId
          ? eq(professionalLocations.id, options.locationId)
          : undefined,
        options.locationIds
          ? inArray(professionalLocations.id, options.locationIds)
          : undefined,
        eq(services.isActive, true),
        eq(beautyWorlds.bookingEnabled, true),
        eq(professionalLocations.isActive, true),
        eq(professionalProfiles.isPublic, true),
        eq(users.status, "active"),
        eq(users.role, "PROFESSIONAL"),
        publicRoleVerificationFilter(users.emailVerified),
        options.requireWeeklyHours
          ? hasWorkingHoursAtLocation(
              services.professionalId,
              professionalLocations.id,
            )
          : undefined,
      ),
    )
    .orderBy(asc(services.id), asc(professionalLocations.id))
    .limit(options.limit);
}

export type BookableTarget = Awaited<
  ReturnType<typeof listBookableTargets>
>[number];

export async function loadAvailabilityRows(
  db: DbExecutor,
  professionalIds: string[],
  from: number,
  to: number,
  now: Date,
  pendingHours: number,
) {
  const weekly = await db
    .select({
      professionalId: workingHours.professionalId,
      locationId: workingHours.locationId,
      dayOfWeek: workingHours.dayOfWeek,
      startTime: workingHours.startTime,
      endTime: workingHours.endTime,
    })
    .from(workingHours)
    .where(inArray(workingHours.professionalId, professionalIds));
  // All supported wall dates fall within a day of these UTC bounds.
  const exceptions = await db
    .select({
      professionalId: availabilityExceptions.professionalId,
      locationId: availabilityExceptions.locationId,
      date: availabilityExceptions.date,
      startTime: availabilityExceptions.startTime,
      endTime: availabilityExceptions.endTime,
      type: availabilityExceptions.type,
    })
    .from(availabilityExceptions)
    .where(
      and(
        inArray(availabilityExceptions.professionalId, professionalIds),
        gte(
          availabilityExceptions.date,
          new Date(from - DAY).toISOString().slice(0, 10),
        ),
        lte(
          availabilityExceptions.date,
          new Date(to + DAY).toISOString().slice(0, 10),
        ),
      ),
    );
  const busy = await db
    .select({
      professionalId: bookings.professionalId,
      startsAt: bookings.startsAt,
      endsAt: bookings.endsAt,
    })
    .from(bookings)
    .where(
      and(
        inArray(bookings.professionalId, professionalIds),
        // The database constrains bookings to at most 12 hours.
        gte(bookings.startsAt, new Date(from - DAY / 2)),
        lt(bookings.startsAt, new Date(to)),
        gt(bookings.endsAt, new Date(from)),
        or(
          inArray(bookings.status, ["confirmed", "completed"]),
          and(
            eq(bookings.status, "pending"),
            sql`${pendingExpirySql(pendingHours)} > ${now.toISOString()}::timestamptz`,
          ),
        ),
      ),
    );
  return { weekly, exceptions, busy };
}
