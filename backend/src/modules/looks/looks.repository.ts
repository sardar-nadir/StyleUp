import "server-only";

import { publicRoleVerificationFilter } from "@/modules/auth/email-verification-policy";

import { and, asc, desc, eq, exists, gt, inArray, or, sql } from "drizzle-orm";

import {
  beautyWorlds,
  glowIds,
  lookMedia,
  looks,
  lookServices,
  mediaAssets,
  professionalLocations,
  professionalProfiles,
  services,
  users,
  workingHours,
} from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";
import { publicPortfolioMediaFilter } from "@/modules/media/portfolio-media.service";

const columns = () => ({
  id: looks.id,
  publicId: looks.publicId,
  professionalId: looks.professionalId,
  ownerId: professionalProfiles.userId,
  worldId: looks.worldId,
  worldSlug: beautyWorlds.slug,
  worldName: beautyWorlds.name,
  bookingEnabled: beautyWorlds.bookingEnabled,
  contentEnabled: beautyWorlds.contentEnabled,
  title: looks.title,
  description: looks.description,
  coverCrop: looks.coverCrop,
  visibility: looks.visibility,
  status: looks.status,
  publishedAt: looks.publishedAt,
  // Keep PostgreSQL's microsecond precision for keyset comparisons.
  publishedCursor: sql<
    string | null
  >`to_char(${looks.publishedAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
  updatedAt: looks.updatedAt,
  displayName: professionalProfiles.displayName,
  slug: professionalProfiles.slug,
  glowId: glowIds.glowId,
  avatarId: mediaAssets.id,
  profileBookable: sql<boolean>`(${publicRoleVerificationFilter(users.emailVerified)}
    AND ${users.status} = 'active' AND ${users.role} = 'PROFESSIONAL' AND ${professionalProfiles.isPublic}
    AND EXISTS (
      SELECT 1 FROM ${professionalLocations}
      JOIN ${workingHours} ON ${workingHours.professionalId} = ${professionalLocations.professionalId}
        AND (${workingHours.locationId} IS NULL OR ${workingHours.locationId} = ${professionalLocations.id})
      WHERE ${professionalLocations.professionalId} = ${looks.professionalId} AND ${professionalLocations.isActive}
    ))`,
});

function selectLooks(db: DbExecutor) {
  return db
    .select(columns())
    .from(looks)
    .innerJoin(beautyWorlds, eq(looks.worldId, beautyWorlds.id))
    .innerJoin(
      professionalProfiles,
      eq(looks.professionalId, professionalProfiles.id),
    )
    .innerJoin(users, eq(professionalProfiles.userId, users.id))
    .innerJoin(glowIds, eq(glowIds.userId, users.id))
    .leftJoin(
      mediaAssets,
      and(
        eq(mediaAssets.id, professionalProfiles.avatarMediaId),
        publicPortfolioMediaFilter(professionalProfiles.userId),
      ),
    );
}

/**
 * What anyone may see. `ownerPreview` drops only the published-profile rule, for
 * the owner's own preview of a hidden profile; callers must scope it to that owner.
 */
function publicLookFilter(
  db: DbExecutor,
  listed: boolean,
  ownerPreview = false,
) {
  return and(
    eq(looks.status, "published"),
    listed ? eq(looks.visibility, "public") : undefined,
    eq(beautyWorlds.contentEnabled, true),
    ownerPreview ? undefined : eq(professionalProfiles.isPublic, true),
    eq(users.role, "PROFESSIONAL"),
    eq(users.status, "active"),
    exists(
      db
        .select({ id: lookMedia.mediaId })
        .from(lookMedia)
        .innerJoin(mediaAssets, eq(mediaAssets.id, lookMedia.mediaId))
        .where(
          and(
            eq(lookMedia.lookId, looks.id),
            publicPortfolioMediaFilter(professionalProfiles.userId),
          ),
        ),
    ),
  );
}

export async function findLook(
  db: DbExecutor,
  identifier: string,
  scope: { ownerId: string } | "public",
) {
  const key =
    identifier.length === 36
      ? eq(looks.id, identifier)
      : eq(looks.publicId, identifier);
  const policy =
    scope === "public"
      ? publicLookFilter(db, false)
      : eq(professionalProfiles.userId, scope.ownerId);
  const [row] = await selectLooks(db).where(and(key, policy)).limit(1);
  return row;
}

export function listOwnedLooks(
  db: DbExecutor,
  ownerId: string,
  limit: number,
  afterId?: string,
) {
  return selectLooks(db)
    .where(
      and(
        eq(professionalProfiles.userId, ownerId),
        afterId ? gt(looks.id, afterId) : undefined,
      ),
    )
    .orderBy(asc(looks.id))
    .limit(limit);
}

export function listPublicLooks(
  db: DbExecutor,
  options: {
    world?: string;
    professional?: string;
    professionalId?: string;
    /** The owner's preview of their own hidden profile; needs `professionalId`. */
    ownerPreview?: boolean;
    limit: number;
    after?: [string, string];
  },
) {
  const { world, professional, professionalId, limit, after } = options;
  const ownerPreview = !!options.ownerPreview && !!professionalId;
  return selectLooks(db)
    .where(
      and(
        publicLookFilter(db, true, ownerPreview),
        world ? eq(beautyWorlds.slug, world) : undefined,
        professional
          ? or(
              eq(professionalProfiles.slug, professional),
              eq(glowIds.glowId, professional),
            )
          : undefined,
        professionalId ? eq(looks.professionalId, professionalId) : undefined,
        after
          ? sql`(${looks.publishedAt}, ${looks.id}) < (${after[0]}::timestamptz, ${after[1]}::uuid)`
          : undefined,
      ),
    )
    .orderBy(desc(looks.publishedAt), desc(looks.id))
    .limit(limit);
}

export function listPublicLookPreviews(
  db: DbExecutor,
  professionalIds: string[],
) {
  const preview = db
    .select({
      id: looks.id,
      publicId: looks.publicId,
      title: looks.title,
    })
    .from(looks)
    .innerJoin(beautyWorlds, eq(looks.worldId, beautyWorlds.id))
    .where(
      and(
        eq(looks.professionalId, professionalProfiles.id),
        publicLookFilter(db, true),
      ),
    )
    .orderBy(desc(looks.publishedAt), desc(looks.id))
    .limit(1)
    .as("preview");

  return db
    .select({
      professionalId: professionalProfiles.id,
      id: preview.id,
      publicId: preview.publicId,
      title: preview.title,
    })
    .from(professionalProfiles)
    .innerJoin(users, eq(professionalProfiles.userId, users.id))
    .innerJoinLateral(preview, sql`true`)
    .where(inArray(professionalProfiles.id, professionalIds));
}

export type LookRow = Awaited<ReturnType<typeof listOwnedLooks>>[number];

export function listLookImages(
  db: DbExecutor,
  lookIds: string[],
  publicOnly: boolean,
) {
  const eligible = publicPortfolioMediaFilter(professionalProfiles.userId);
  return db
    .select({
      lookId: lookMedia.lookId,
      id: mediaAssets.id,
      position: lookMedia.position,
      width: mediaAssets.width,
      height: mediaAssets.height,
      contentType: mediaAssets.mimeType,
      eligible: sql<boolean>`(${eligible}) IS TRUE`,
    })
    .from(lookMedia)
    .innerJoin(looks, eq(looks.id, lookMedia.lookId))
    .innerJoin(
      professionalProfiles,
      eq(professionalProfiles.id, looks.professionalId),
    )
    .innerJoin(
      mediaAssets,
      and(
        eq(mediaAssets.id, lookMedia.mediaId),
        eq(mediaAssets.ownerId, professionalProfiles.userId),
      ),
    )
    .where(
      and(
        inArray(lookMedia.lookId, lookIds),
        publicOnly ? eligible : undefined,
      ),
    )
    .orderBy(asc(lookMedia.lookId), asc(lookMedia.position));
}

export function listLookServices(
  db: DbExecutor,
  lookIds: string[],
  publicOnly: boolean,
) {
  return db
    .select({
      lookId: lookServices.lookId,
      id: services.id,
      name: services.name,
      description: services.description,
      priceMinor: services.priceMinor,
      currency: services.currency,
      durationMinutes: services.durationMinutes,
      isActive: services.isActive,
    })
    .from(lookServices)
    .innerJoin(services, eq(services.id, lookServices.serviceId))
    .where(
      and(
        inArray(lookServices.lookId, lookIds),
        publicOnly ? eq(services.isActive, true) : undefined,
      ),
    )
    .orderBy(asc(lookServices.lookId), asc(services.id));
}

export function lockEligibleLookImages(
  db: DbExecutor,
  ownerId: string,
  ids: string[],
) {
  return db
    .select({ id: mediaAssets.id })
    .from(mediaAssets)
    .where(
      and(inArray(mediaAssets.id, ids), publicPortfolioMediaFilter(ownerId)),
    )
    .orderBy(asc(mediaAssets.id))
    .for("share");
}

export async function countEligibleServices(
  db: DbExecutor,
  professionalId: string,
  worldId: string,
  ids: string[],
) {
  const rows = await db
    .select({ id: services.id })
    .from(services)
    .where(
      and(
        inArray(services.id, ids),
        eq(services.professionalId, professionalId),
        eq(services.worldId, worldId),
        eq(services.isActive, true),
      ),
    );
  return rows.length;
}

export async function insertLook(
  db: DbExecutor,
  input: typeof looks.$inferInsert,
) {
  const [row] = await db
    .insert(looks)
    .values(input)
    .returning({ id: looks.id });
  if (!row) throw new Error("Look insert returned no row");
  return row.id;
}

export async function updateLook(
  db: DbExecutor,
  id: string,
  patch: Partial<
    Pick<
      typeof looks.$inferInsert,
      | "title"
      | "description"
      | "coverCrop"
      | "visibility"
      | "status"
      | "publishedAt"
    >
  >,
) {
  await db
    .update(looks)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(looks.id, id));
}

export async function replaceLookImages(
  db: DbExecutor,
  id: string,
  images: string[],
) {
  await db.delete(lookMedia).where(eq(lookMedia.lookId, id));
  if (images.length) {
    await db
      .insert(lookMedia)
      .values(
        images.map((mediaId, position) => ({ lookId: id, mediaId, position })),
      );
  }
}

export async function replaceLookServices(
  db: DbExecutor,
  row: { id: string; professionalId: string; worldId: string },
  linked: string[],
) {
  await db.delete(lookServices).where(eq(lookServices.lookId, row.id));
  if (linked.length) {
    await db.insert(lookServices).values(
      linked.map((serviceId) => ({
        lookId: row.id,
        professionalId: row.professionalId,
        worldId: row.worldId,
        serviceId,
      })),
    );
  }
}
