import "server-only";

import { publicRoleVerificationFilter } from "@/modules/auth/email-verification-policy";

import { and, eq, inArray, sql, type SQL } from "drizzle-orm";

import { beautyWorlds, professionalWorlds } from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";
import { hasWorkingHoursAtLocation } from "@/modules/availability/booking-availability.service";
import { publicPortfolioMediaFilter } from "@/modules/media/portfolio-media.service";
import type { PublicServiceDto } from "@/modules/services/services.dto";
import { substringPattern } from "@/shared/validation/search";

import type { DiscoveryQuery } from "./discovery.schemas";
import { boundingBox, EARTH_RADIUS_KM } from "./geo";

export type DiscoveryCandidate = {
  id: string;
  glowId: string;
  slug: string;
  displayName: string;
  businessName: string | null;
  avatarId: string | null;
  ready: boolean;
  rank: number;
  distance: number | null;
  sortKey: number;
};

type LocationRow = {
  professionalId: string;
  id: string;
  label: string | null;
  city: string;
  region: string | null;
  countryCode: string;
  isPrimary: boolean;
  addressLine1: string | null;
  addressLine2: string | null;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
  distance: number | null;
};

const uuidList = (ids: string[]) =>
  sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
const where = (terms: (SQL | undefined)[]) =>
  sql.join(
    terms.filter((term) => term !== undefined),
    sql` AND `,
  );

function locationScope(query: DiscoveryQuery, ids?: string[]) {
  const { nearby, city, region, postalCode, countryCode } = query;
  const filters = [
    sql`l.is_active`,
    ids ? sql`l.professional_id IN (${uuidList(ids)})` : undefined,
    city ? sql`lower(l.city) = lower(${city})` : undefined,
    region ? sql`lower(l.region) = lower(${region})` : undefined,
    postalCode
      ? sql`l.is_address_public AND lower(l.postal_code) = lower(${postalCode})`
      : undefined,
    countryCode ? sql`l.country_code = ${countryCode}` : undefined,
  ];
  if (!nearby) {
    return sql`SELECT l.*, NULL::double precision AS distance FROM professional_locations l WHERE ${where(filters)}`;
  }

  const { south, north, longitude } = boundingBox(nearby);
  const lngFilter = longitude
    ? longitude.wraps
      ? sql`(l.longitude >= ${longitude.west} OR l.longitude <= ${longitude.east})`
      : sql`l.longitude BETWEEN ${longitude.west} AND ${longitude.east}`
    : undefined;
  // The radius comparison uses great-circle distance after the indexed bounding box.
  const squaredChord = sql`power(sin(radians(l.latitude - ${nearby.latitude}::float8) / 2), 2)
    + cos(radians(${nearby.latitude}::float8)) * cos(radians(l.latitude))
    * power(sin(radians(l.longitude - ${nearby.longitude}::float8) / 2), 2)`;

  return sql`
    SELECT bounded.* FROM (
      SELECT l.*, 2 * ${EARTH_RADIUS_KM}::float8 * asin(sqrt(least(1, ${squaredChord}))) AS distance
      FROM professional_locations l
      WHERE ${where([
        ...filters,
        sql`l.is_address_public`,
        sql`l.latitude IS NOT NULL AND l.longitude IS NOT NULL`,
        sql`l.latitude BETWEEN ${south} AND ${north}`,
        lngFilter,
      ])}
    ) bounded WHERE bounded.distance <= ${nearby.radiusKm}`;
}

export const hasLocationFilter = (query: DiscoveryQuery) =>
  Boolean(
    query.nearby ||
    query.city ||
    query.region ||
    query.postalCode ||
    query.countryCode,
  );

function serviceScope(query: DiscoveryQuery) {
  return where([
    sql`s.is_active AND w.booking_enabled`,
    query.world ? sql`w.slug = ${query.world}` : undefined,
    query.serviceId ? sql`s.id = ${query.serviceId}::uuid` : undefined,
    query.service
      ? sql`lower(s.name) LIKE lower(${substringPattern(query.service)})`
      : undefined,
    query.currency ? sql`s.currency = ${query.currency}` : undefined,
    query.minPriceMinor !== undefined
      ? sql`s.price_minor >= ${query.minPriceMinor}`
      : undefined,
    query.maxPriceMinor !== undefined
      ? sql`s.price_minor <= ${query.maxPriceMinor}`
      : undefined,
  ]);
}

function matchingName(query: DiscoveryQuery) {
  return query.q
    ? sql`lower(s.name) LIKE lower(${substringPattern(query.q)})`
    : sql`true`;
}

export async function listDiscoveryCandidates(
  db: DbExecutor,
  query: DiscoveryQuery,
  after?: [number, string],
) {
  const scopedLocations = hasLocationFilter(query);
  const scopedServices = Boolean(
    query.service || query.serviceId || query.currency,
  );
  const priceSort = query.sort === "price" || query.sort === "-price";
  const pattern = query.q && substringPattern(query.q);
  // People type GlowIDs with or without the @; handles are stored lowercase.
  const handle = query.q?.replace(/^@/, "").toLowerCase();
  const ctes = [
    scopedLocations ? sql`places AS (${locationScope(query)})` : undefined,
    pattern
      ? sql`hits AS (
      SELECT id, max(weight)::int AS relevance FROM (
        SELECT p.id, CASE WHEN g.glow_id = ${handle} THEN 4 ELSE 3 END AS weight
        FROM professional_profiles p JOIN glow_ids g ON g.user_id = p.user_id
        WHERE p.is_public AND g.glow_id LIKE ${substringPattern(handle ?? "")}
        UNION ALL
        SELECT id, 3 AS weight FROM professional_profiles
        WHERE is_public AND lower(display_name) LIKE lower(${pattern})
        UNION ALL
        SELECT id, 2 AS weight FROM professional_profiles
        WHERE is_public AND business_name IS NOT NULL AND lower(business_name) LIKE lower(${pattern})
        UNION ALL
        SELECT s.professional_id, 1 AS weight FROM services s JOIN beauty_worlds w ON w.id = s.world_id
        WHERE ${serviceScope(query)} AND ${matchingName(query)}
      ) named GROUP BY id
    )`
      : undefined,
  ];
  const availabilityAt = scopedLocations
    ? sql`places l WHERE l.professional_id = p.id`
    : sql`professional_locations l WHERE l.professional_id = p.id AND l.is_active`;
  const relevantOffer = pattern
    ? sql`(hits.relevance >= 2 OR ${matchingName(query)})`
    : sql`true`;
  const matchingOffers = sql`FROM services s JOIN beauty_worlds w ON w.id = s.world_id
    WHERE s.professional_id = p.id AND ${serviceScope(query)} AND ${relevantOffer}`;
  const ready = sql`(${publicRoleVerificationFilter(sql`u.email_verified`)} AND EXISTS (SELECT 1 ${matchingOffers})
    AND EXISTS (SELECT 1 FROM ${availabilityAt} AND ${hasWorkingHoursAtLocation(sql`l.professional_id`, sql`l.id`)}))`;
  const distance = query.nearby ? sql`place.distance` : sql`NULL::float8`;
  const rank = pattern ? sql`hits.relevance` : sql`0`;
  let sortKey = sql`-${rank}`;
  if (query.sort === "distance") sortKey = distance;
  if (priceSort) {
    const minimum = sql`(SELECT min(s.price_minor) ${matchingOffers})`;
    sortKey = query.sort === "price" ? minimum : sql`-${minimum}`;
  }

  const result = await db.execute<DiscoveryCandidate>(sql`
    WITH ${sql.join(
      [
        ...ctes.filter((part) => part !== undefined),
        sql`candidates AS (
      SELECT p.id, g.glow_id AS "glowId", p.slug, p.display_name AS "displayName",
        p.business_name AS "businessName", media_assets.id AS "avatarId",
        ${rank} AS rank, ${distance} AS distance, ${sortKey}::float8 AS "sortKey",
        ${ready} AS ready
      FROM professional_profiles p
      JOIN users u ON u.id = p.user_id
      JOIN glow_ids g ON g.user_id = p.user_id
      LEFT JOIN media_assets ON media_assets.id = p.avatar_media_id
        AND ${publicPortfolioMediaFilter(sql`p.user_id`)}
      ${pattern ? sql`JOIN hits ON hits.id = p.id` : sql``}
      ${
        scopedLocations
          ? sql`JOIN (
        SELECT professional_id, min(distance) AS distance FROM places GROUP BY professional_id
      ) place ON place.professional_id = p.id`
          : sql``
      }
      WHERE ${where([
        sql`p.is_public AND u.status = 'active' AND u.role = 'PROFESSIONAL'`,
        query.world
          ? sql`EXISTS (
          SELECT 1 FROM professional_worlds pw JOIN beauty_worlds w ON w.id = pw.world_id
          WHERE pw.professional_id = p.id AND w.slug = ${query.world}
            AND (w.booking_enabled OR w.content_enabled)
        )`
          : undefined,
        scopedServices ? sql`EXISTS (SELECT 1 ${matchingOffers})` : undefined,
      ])}
    )`,
      ],
      sql`, `,
    )}
    SELECT * FROM candidates
    WHERE ${where([
      sql`"sortKey" IS NOT NULL`,
      query.bookingReady !== undefined
        ? sql`ready = ${query.bookingReady}`
        : undefined,
      after
        ? sql`("sortKey", "glowId") > (${after[0]}::float8, ${after[1]}::text)`
        : undefined,
    ])}
    ORDER BY "sortKey", "glowId"
    LIMIT ${query.limit + 1}
  `);
  return result.rows;
}

export async function discoveryLocations(
  db: DbExecutor,
  query: DiscoveryQuery,
  ids: string[],
) {
  const { rows } = await db.execute<LocationRow>(sql`
    SELECT l.professional_id AS "professionalId", l.id, l.city, l.region,
      l.country_code AS "countryCode", l.is_primary AS "isPrimary", l.distance,
      CASE WHEN l.is_address_public THEN l.label END AS label,
      CASE WHEN l.is_address_public THEN l.address_line1 END AS "addressLine1",
      CASE WHEN l.is_address_public THEN l.address_line2 END AS "addressLine2",
      CASE WHEN l.is_address_public THEN l.postal_code END AS "postalCode",
      CASE WHEN l.is_address_public THEN l.latitude END AS latitude,
      CASE WHEN l.is_address_public THEN l.longitude END AS longitude
    FROM (${locationScope(query, ids)}) l
    ORDER BY l.distance NULLS LAST, l.is_primary DESC, l.id
  `);
  return rows;
}

export function discoveryWorlds(db: DbExecutor, ids: string[]) {
  return db
    .select({
      professionalId: professionalWorlds.professionalId,
      slug: beautyWorlds.slug,
      name: beautyWorlds.name,
      bookingEnabled: beautyWorlds.bookingEnabled,
      contentEnabled: beautyWorlds.contentEnabled,
    })
    .from(professionalWorlds)
    .innerJoin(beautyWorlds, eq(beautyWorlds.id, professionalWorlds.worldId))
    .where(
      and(
        inArray(professionalWorlds.professionalId, ids),
        sql`(${beautyWorlds.bookingEnabled} OR ${beautyWorlds.contentEnabled})`,
      ),
    )
    .orderBy(beautyWorlds.sortOrder, beautyWorlds.slug);
}

export async function discoveryServices(
  db: DbExecutor,
  query: DiscoveryQuery,
  candidates: DiscoveryCandidate[],
) {
  const matched = sql.join(
    candidates.map(({ id, rank }) => sql`(${id}::uuid, ${rank}::int)`),
    sql`, `,
  );
  const { rows } = await db.execute<
    Pick<PublicServiceDto, keyof PublicServiceDto> & { professionalId: string }
  >(sql`
    SELECT chosen.* FROM (VALUES ${matched}) p(id, rank)
    CROSS JOIN LATERAL (
      SELECT s.professional_id AS "professionalId", s.id, s.name, s.description,
        jsonb_build_object('slug', w.slug, 'name', w.name) AS world,
        s.price_minor AS "priceMinor", s.currency, s.duration_minutes AS "durationMinutes"
      FROM services s JOIN beauty_worlds w ON w.id = s.world_id
      WHERE s.professional_id = p.id AND ${serviceScope(query)}
        AND (p.rank >= 2 OR ${matchingName(query)})
      ORDER BY CASE WHEN ${matchingName(query)} THEN 0 ELSE 1 END,
        s.currency, s.price_minor, s.id
      LIMIT 3
    ) chosen
  `);
  return rows;
}
