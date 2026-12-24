import "server-only";

import { and, eq, or, sql, type SQL } from "drizzle-orm";

import {
  glowIds,
  mediaAssets,
  professionalProfiles,
  users,
} from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";
import { publicPortfolioMediaFilter } from "@/modules/media/portfolio-media.service";

export type ProfessionalProfileRow = typeof professionalProfiles.$inferSelect;

export async function findProfessionalProfile(
  db: DbExecutor,
  userId: string,
  { forUpdate = false } = {},
): Promise<ProfessionalProfileRow | null> {
  const query = db
    .select()
    .from(professionalProfiles)
    .where(eq(professionalProfiles.userId, userId))
    .limit(1);
  const [row] = await (forUpdate ? query.for("update") : query);
  return row ?? null;
}

export async function insertProfessionalProfileIfAbsent(
  db: DbExecutor,
  values: {
    userId: string;
    slug: string;
    displayName: string;
    timezone: string;
  },
): Promise<void> {
  await db.insert(professionalProfiles).values(values).onConflictDoNothing();
}

export async function updateProfessionalProfile(
  db: DbExecutor,
  userId: string,
  patch: Partial<
    Pick<
      ProfessionalProfileRow,
      | "displayName"
      | "bio"
      | "businessName"
      | "websiteUrl"
      | "timezone"
      | "isPublic"
      | "avatarMediaId"
    >
  >,
): Promise<ProfessionalProfileRow | null> {
  const [row] = await db
    .update(professionalProfiles)
    .set(patch)
    .where(eq(professionalProfiles.userId, userId))
    .returning();
  return row ?? null;
}

/**
 * One round trip for every onboarding and readiness count, all derived from
 * real rows. Working hours count only when they apply to an active location
 * (or to every location). "Bookable" services are active services in a world
 * where booking is enabled.
 */
export interface BookingScope {
  worldId?: string;
  serviceId?: string;
  locationId?: string;
}

export async function countOnboardingFacts(
  db: DbExecutor,
  professionalId: string,
  { worldId, serviceId, locationId }: BookingScope = {},
) {
  const result = await db.execute<{
    worlds: number;
    bookable_worlds: number;
    services: number;
    bookable_services: number;
    locations: number;
    hours: number;
    bookable_locations: number;
    bookable_hours: number;
    account_active: boolean;
    email_verified: boolean;
  }>(sql`
    WITH memberships AS (
      SELECT w.id, w.booking_enabled, w.content_enabled
      FROM professional_worlds pw JOIN beauty_worlds w ON w.id = pw.world_id
      WHERE pw.professional_id = ${professionalId}
    ), offered AS (
      SELECT s.id, s.is_active, m.id AS world_id, m.booking_enabled
      FROM services s JOIN memberships m ON m.id = s.world_id
      WHERE s.professional_id = ${professionalId}
    ), active_locations AS (
      SELECT id FROM professional_locations WHERE professional_id = ${professionalId} AND is_active
    ), scoped_locations AS (
      SELECT id FROM active_locations
      ${locationId ? sql`WHERE id = ${locationId}` : sql``}
    ), scoped_worlds AS (
      SELECT id FROM memberships m WHERE m.booking_enabled
      ${worldId ? sql`AND m.id = ${worldId}` : sql``}
      ${serviceId ? sql`AND EXISTS (SELECT 1 FROM offered o WHERE o.world_id = m.id AND o.id = ${serviceId})` : sql``}
    )
    SELECT
      (SELECT count(*)::int FROM memberships WHERE booking_enabled OR content_enabled) AS worlds,
      (SELECT count(*)::int FROM scoped_worlds) AS bookable_worlds,
      (SELECT count(*)::int FROM offered WHERE is_active AND booking_enabled) AS services,
      (SELECT count(*)::int FROM offered o JOIN scoped_worlds w ON w.id = o.world_id
        WHERE o.is_active ${serviceId ? sql`AND o.id = ${serviceId}` : sql``}) AS bookable_services,
      (SELECT count(*)::int FROM active_locations) AS locations,
      (SELECT count(*)::int FROM working_hours h
        WHERE h.professional_id = ${professionalId} AND EXISTS (
          SELECT 1 FROM active_locations l WHERE h.location_id IS NULL OR h.location_id = l.id
        )) AS hours,
      (SELECT count(*)::int FROM scoped_locations) AS bookable_locations,
      (SELECT count(*)::int FROM working_hours h
        WHERE h.professional_id = ${professionalId} AND EXISTS (
          SELECT 1 FROM scoped_locations l WHERE h.location_id IS NULL OR h.location_id = l.id
        )) AS bookable_hours,
      u.status = 'active' AND u.role = 'PROFESSIONAL' AS account_active,
      u.email_verified AS email_verified
    FROM professional_profiles p JOIN users u ON u.id = p.user_id
    WHERE p.id = ${professionalId}
  `);
  const row = result.rows[0];
  return {
    worlds: Number(row?.worlds ?? 0),
    bookableWorlds: Number(row?.bookable_worlds ?? 0),
    activeServices: Number(row?.services ?? 0),
    bookableServices: Number(row?.bookable_services ?? 0),
    locations: Number(row?.locations ?? 0),
    workingHours: Number(row?.hours ?? 0),
    bookableLocations: Number(row?.bookable_locations ?? 0),
    bookableHours: Number(row?.bookable_hours ?? 0),
    accountActive: row?.account_active === true,
    emailVerified: row?.email_verified === true,
  };
}

export type OnboardingCounts = Awaited<ReturnType<typeof countOnboardingFacts>>;

function selectProfessionalCard(db: DbExecutor, match: SQL | undefined) {
  return (
    db
      .select({
        glowId: glowIds.glowId,
        slug: professionalProfiles.slug,
        displayName: professionalProfiles.displayName,
        bio: professionalProfiles.bio,
        businessName: professionalProfiles.businessName,
        websiteUrl: professionalProfiles.websiteUrl,
        timezone: professionalProfiles.timezone,
        isPublic: professionalProfiles.isPublic,
        id: professionalProfiles.id,
        avatarId: mediaAssets.id,
      })
      .from(professionalProfiles)
      .innerJoin(users, eq(users.id, professionalProfiles.userId))
      .innerJoin(glowIds, eq(glowIds.userId, professionalProfiles.userId))
      // The photo shows only while it is a verified public portfolio image.
      .leftJoin(
        mediaAssets,
        and(
          eq(mediaAssets.id, professionalProfiles.avatarMediaId),
          publicPortfolioMediaFilter(professionalProfiles.userId),
        ),
      )
      .where(
        and(match, eq(users.status, "active"), eq(users.role, "PROFESSIONAL")),
      )
      .limit(1)
  );
}

/** A published profile of an active account, found by slug or GlowID. */
export async function findPublicProfessional(
  db: DbExecutor,
  identifier: string,
) {
  const [row] = await selectProfessionalCard(
    db,
    and(
      or(
        eq(professionalProfiles.slug, identifier),
        eq(glowIds.glowId, identifier),
      ),
      eq(professionalProfiles.isPublic, true),
    ),
  );
  return row ?? null;
}

/** The signed-in owner's own profile card, published or hidden, for a preview. */
export async function findOwnProfessionalCard(db: DbExecutor, userId: string) {
  const [row] = await selectProfessionalCard(
    db,
    eq(professionalProfiles.userId, userId),
  );
  return row ?? null;
}
