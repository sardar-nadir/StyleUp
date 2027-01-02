import "server-only";

import { verificationAllows } from "@/modules/auth/email-verification-policy";

import { upcomingSlotsByService } from "@/modules/availability/booking-availability.service";
import { bookingEntryUrl } from "@/server/urls";

import { randomBytes } from "node:crypto";
import { z } from "zod";

import { getDb } from "@/infrastructure/db/client";
import { classifyDbError } from "@/infrastructure/db/errors";
import type { DbExecutor } from "@/infrastructure/db/types";
import { recordAudit, type AuditAction } from "@/modules/audit/audit.service";
import {
  assertPermission,
  assertVerified,
  type AuthUser,
} from "@/modules/auth/authorization";
import { hasPermission } from "@/modules/auth/permissions";
import { mediaAccessPath } from "@/modules/media/portfolio-media.service";
import {
  requireProfessionalProfile,
  requirePublicProfessional,
} from "@/modules/professionals/professional-access.service";
import { requireWorldCapability } from "@/modules/worlds/worlds.service";
import {
  buildPage,
  decodeCursor,
  encodeCursor,
} from "@/server/http/pagination";
import { publicLookPath, publicLookUrl, publicProfileUrl } from "@/server/urls";
import { ConflictError, NotFoundError, ValidationError } from "@/shared/errors";

import {
  countEligibleServices,
  findLook,
  insertLook,
  listLookImages,
  listLookServices,
  listOwnedLooks,
  listPublicLookPreviews,
  listPublicLooks,
  lockEligibleLookImages,
  replaceLookImages,
  replaceLookServices,
  updateLook,
  type LookRow,
} from "./looks.repository";
import type {
  CreateLookInput,
  FeedQuery,
  LookPageQuery,
  UpdateLookInput,
} from "./looks.schemas";

const publicCursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);
const readSnapshot = {
  isolationLevel: "repeatable read",
  accessMode: "read only",
} as const;

function groupByLook<T extends { lookId: string }>(rows: T[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.lookId);
    if (group) group.push(row);
    else groups.set(row.lookId, [row]);
  }
  return groups;
}

type Images = Awaited<ReturnType<typeof listLookImages>>;
type Services = Awaited<ReturnType<typeof listLookServices>>;

function publicDto(
  row: LookRow,
  images: Images,
  services: Services,
  next?: Awaited<ReturnType<typeof upcomingSlotsByService>>,
) {
  const canBook =
    row.status === "published" &&
    row.contentEnabled &&
    row.bookingEnabled &&
    row.profileBookable &&
    images.some((image) => image.eligible);
  const offerings = services
    .filter((service) => service.isActive)
    .map((service) => ({
      id: service.id,
      name: service.name,
      description: service.description,
      priceMinor: service.priceMinor,
      currency: service.currency,
      durationMinutes: service.durationMinutes,
      booking: {
        eligible: canBook,
        entryUrl: canBook
          ? bookingEntryUrl(row.publicId, service.id, true)
          : null,
        nextAvailableAt: canBook
          ? (next?.get(service.id)?.[0]?.startsAt ?? null)
          : null,
      },
    }));
  const upcomingSlots = canBook
    ? offerings
        .flatMap(({ id }) =>
          (next?.get(id) ?? []).map((slot) => ({ serviceId: id, ...slot })),
        )
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        .filter((slot, i, slots) => slot.startsAt !== slots[i - 1]?.startsAt)
        .slice(0, 2)
    : [];
  return {
    publicId: row.publicId,
    title: row.title,
    description: row.description,
    world: { slug: row.worldSlug, name: row.worldName },
    professional: {
      glowId: row.glowId,
      slug: row.slug,
      displayName: row.displayName,
      profileImage: row.avatarId
        ? { accessUrl: mediaAccessPath(row.avatarId) }
        : null,
      glowIdUrl: publicProfileUrl(row.glowId),
    },
    shareUrl: publicLookUrl(row.publicId),
    apiUrl: publicLookPath(row.publicId),
    publishedAt: row.publishedAt?.toISOString() ?? null,
    images: images
      .filter((image) => image.eligible)
      .map(({ id, position, width, height, contentType }) => ({
        id,
        position,
        width,
        height,
        contentType,
        accessUrl: mediaAccessPath(id),
      })),
    coverCrop: row.coverCrop,
    services: offerings,
    booking: {
      eligible: offerings.some((service) => service.booking.eligible),
      nextAvailableAt: upcomingSlots[0]?.startsAt ?? null,
      upcomingSlots,
    },
  };
}

export type PublicLookDto = ReturnType<typeof publicDto>;

function ownerDto(row: LookRow, images: Images, services: Services) {
  return {
    ...publicDto(row, images, services),
    id: row.id,
    status: row.status,
    visibility: row.visibility,
    updatedAt: row.updatedAt.toISOString(),
    mediaIds: images.map(({ id }) => id),
    serviceIds: services.map(({ id }) => id),
  };
}

async function related(db: DbExecutor, rows: LookRow[], publicOnly: boolean) {
  const ids = rows.map(({ id }) => id);
  const images = groupByLook(
    ids.length ? await listLookImages(db, ids, publicOnly) : [],
  );
  const services = groupByLook(
    ids.length ? await listLookServices(db, ids, publicOnly) : [],
  );
  return { images, services };
}

async function loadOwned(db: DbExecutor, id: string, ownerId: string) {
  const row = await findLook(db, id, { ownerId });
  if (!row) throw new NotFoundError();
  return row;
}

async function toOwnerDto(db: DbExecutor, row: LookRow) {
  const { images, services } = await related(db, [row], false);
  return ownerDto(row, images.get(row.id) ?? [], services.get(row.id) ?? []);
}

function requireLookAccess(user: AuthUser) {
  assertPermission(user, "looks.manage");
  assertVerified(user);
}

async function validateImages(tx: DbExecutor, ownerId: string, ids: string[]) {
  if (
    ids.length &&
    (await lockEligibleLookImages(tx, ownerId, ids)).length !== ids.length
  ) {
    throw new ValidationError([
      {
        path: "mediaIds",
        message: "Use your verified public portfolio images",
      },
    ]);
  }
}

async function validateServices(
  tx: DbExecutor,
  professionalId: string,
  worldId: string,
  bookingEnabled: boolean,
  ids: string[],
) {
  if (
    ids.length &&
    (!bookingEnabled ||
      (await countEligibleServices(tx, professionalId, worldId, ids)) !==
        ids.length)
  ) {
    throw new ValidationError([
      {
        path: "serviceIds",
        message:
          "Use your active services in this booking-enabled Beauty World",
      },
    ]);
  }
}

async function auditLook(
  tx: DbExecutor,
  row: LookRow,
  user: AuthUser,
  action: AuditAction,
  requestId: string,
) {
  await recordAudit(tx, {
    action,
    actorUserId: user.id,
    actorRole: user.role,
    resourceType: "look",
    resourceId: row.id,
    requestId,
    metadata: { status: row.status, visibility: row.visibility },
  });
}

export async function createMyLook(
  user: AuthUser,
  input: CreateLookInput,
  requestId: string,
) {
  requireLookAccess(user);
  try {
    return await getDb().transaction(async (tx) => {
      const { id: professionalId } = await requireProfessionalProfile(
        tx,
        user.id,
        { forUpdate: true },
      );
      const { world: slug, mediaIds, serviceIds, ...fields } = input;
      const { id: worldId, bookingEnabled } = await requireWorldCapability(
        slug,
        "content",
        tx,
      );
      await validateImages(tx, user.id, mediaIds);
      await validateServices(
        tx,
        professionalId,
        worldId,
        bookingEnabled,
        serviceIds,
      );
      const id = await insertLook(tx, {
        ...fields,
        professionalId,
        worldId,
        publicId: randomBytes(16).toString("base64url"),
      });
      await replaceLookImages(tx, id, mediaIds);
      await replaceLookServices(
        tx,
        { id, professionalId, worldId },
        serviceIds,
      );
      const row = await loadOwned(tx, id, user.id);
      await auditLook(tx, row, user, "look.created", requestId);
      return toOwnerDto(tx, row);
    });
  } catch (error) {
    if (classifyDbError(error).constraint === "looks_professional_world_fkey") {
      throw new ConflictError("Join this Beauty World before creating Looks");
    }
    throw error;
  }
}

export async function updateMyLook(
  user: AuthUser,
  id: string,
  input: UpdateLookInput,
  requestId: string,
) {
  requireLookAccess(user);
  return getDb().transaction(async (tx) => {
    await requireProfessionalProfile(tx, user.id, { forUpdate: true });
    const current = await loadOwned(tx, id, user.id);
    if (current.status === "archived")
      throw new ConflictError("Archived Looks cannot be edited");

    const { mediaIds, serviceIds, status = current.status, ...fields } = input;
    if (mediaIds) await validateImages(tx, user.id, mediaIds);
    if (serviceIds)
      await validateServices(
        tx,
        current.professionalId,
        current.worldId,
        current.bookingEnabled,
        serviceIds,
      );
    if (status === "published") {
      await requireWorldCapability(current.worldSlug, "content", tx);
      const images =
        mediaIds ?? (await listLookImages(tx, [id], true)).map(({ id }) => id);
      if (!images.length) {
        throw new ValidationError([
          {
            path: "mediaIds",
            message: "Add a verified public image before publishing",
          },
        ]);
      }
      if (!mediaIds) await validateImages(tx, user.id, images);
    }
    await updateLook(tx, id, {
      // Framing belongs to the photo it was set on.
      ...(mediaIds && { coverCrop: null }),
      ...fields,
      status,
      publishedAt:
        status === "published" ? (current.publishedAt ?? new Date()) : null,
    });
    if (mediaIds) await replaceLookImages(tx, id, mediaIds);
    if (serviceIds) await replaceLookServices(tx, current, serviceIds);
    const row = await loadOwned(tx, id, user.id);
    const action =
      current.status === status
        ? "look.updated"
        : status === "published"
          ? "look.published"
          : "look.unpublished";
    await auditLook(tx, row, user, action, requestId);
    return toOwnerDto(tx, row);
  });
}

export async function archiveMyLook(
  user: AuthUser,
  id: string,
  requestId: string,
) {
  requireLookAccess(user);
  return getDb().transaction(async (tx) => {
    await requireProfessionalProfile(tx, user.id, { forUpdate: true });
    const current = await loadOwned(tx, id, user.id);
    if (current.status === "archived") return toOwnerDto(tx, current);
    await updateLook(tx, id, { status: "archived" });
    const row = await loadOwned(tx, id, user.id);
    await auditLook(tx, row, user, "look.archived", requestId);
    return toOwnerDto(tx, row);
  });
}

export async function listMyLooks(user: AuthUser, query: LookPageQuery) {
  requireLookAccess(user);
  const after = query.cursor
    ? decodeCursor(query.cursor, z.tuple([z.uuid()]))[0]
    : undefined;
  return getDb().transaction(async (tx) => {
    const rows = await listOwnedLooks(tx, user.id, query.limit + 1, after);
    const page = buildPage(rows, query.limit, (row) => encodeCursor([row.id]));
    const { images, services } = await related(tx, page.items, false);
    return {
      items: page.items.map((row) =>
        ownerDto(row, images.get(row.id) ?? [], services.get(row.id) ?? []),
      ),
      nextCursor: page.nextCursor,
    };
  }, readSnapshot);
}

export async function getLook(user: AuthUser | null, identifier: string) {
  return getDb().transaction(async (tx) => {
    if (
      user &&
      verificationAllows(user) &&
      hasPermission(user.role, "looks.manage")
    ) {
      const owned = await findLook(tx, identifier, { ownerId: user.id });
      if (owned) return toOwnerDto(tx, owned);
    }
    if (identifier.length === 36) throw new NotFoundError();
    const row = await findLook(tx, identifier, "public");
    if (!row) throw new NotFoundError();
    const { images, services } = await related(tx, [row], true);
    const offerings = services.get(row.id) ?? [];
    const next = await upcomingSlotsByService(
      tx,
      row.profileBookable && row.bookingEnabled
        ? offerings.map((service) => ({
            serviceId: service.id,
            professionalId: row.professionalId,
          }))
        : [],
      2,
    );
    return publicDto(row, images.get(row.id) ?? [], offerings, next);
  }, readSnapshot);
}

export async function getPublicLookPage(
  tx: DbExecutor,
  query: FeedQuery & { professionalId?: string; ownerPreview?: boolean },
) {
  const after = query.cursor
    ? decodeCursor(query.cursor, publicCursorSchema)
    : undefined;
  const rows = await listPublicLooks(tx, {
    ...query,
    limit: query.limit + 1,
    after,
  });
  const page = buildPage(rows, query.limit, (row) =>
    encodeCursor([row.publishedCursor!, row.id]),
  );
  const { images, services } = await related(tx, page.items, true);
  const next = await upcomingSlotsByService(
    tx,
    page.items.flatMap((row) =>
      row.profileBookable && row.bookingEnabled
        ? (services.get(row.id) ?? []).map((service) => ({
            serviceId: service.id,
            professionalId: row.professionalId,
          }))
        : [],
    ),
    2,
  );
  return {
    items: page.items.map((row) =>
      publicDto(
        row,
        images.get(row.id) ?? [],
        services.get(row.id) ?? [],
        next,
      ),
    ),
    nextCursor: page.nextCursor,
  };
}

export function listGlowFeed(query: FeedQuery) {
  return getDb().transaction(
    (tx) => getPublicLookPage(tx, query),
    readSnapshot,
  );
}

export async function getPublicLookPreviews(
  tx: DbExecutor,
  professionalIds: string[],
) {
  const previews = await listPublicLookPreviews(tx, professionalIds);
  const images = previews.length
    ? groupByLook(
        await listLookImages(
          tx,
          previews.map(({ id }) => id),
          true,
        ),
      )
    : new Map<string, Images>();
  return new Map(
    previews.flatMap(({ professionalId, id, publicId, title }) => {
      const cover = images.get(id)?.[0];
      if (!cover) return [];
      return [
        [
          professionalId,
          {
            publicId,
            title,
            shareUrl: publicLookUrl(publicId),
            cover: {
              width: cover.width,
              height: cover.height,
              contentType: cover.contentType,
              accessUrl: mediaAccessPath(cover.id),
            },
          },
        ] as const,
      ];
    }),
  );
}

export function listPortfolio(identifier: string, query: LookPageQuery) {
  return getDb().transaction(async (tx) => {
    const { id } = await requirePublicProfessional(tx, identifier);
    return getPublicLookPage(tx, { ...query, professionalId: id });
  }, readSnapshot);
}

export const portfolioPath = (identifier: string) =>
  `/api/v1/professionals/${encodeURIComponent(identifier)}/portfolio`;
