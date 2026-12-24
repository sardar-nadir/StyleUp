import "server-only";

import { nextAvailableByService } from "@/modules/availability/booking-availability.service";
import { bookingEntryUrl } from "@/server/urls";
import type { PublicServiceDto } from "@/modules/services/services.dto";

import { generateGlowId } from "@/modules/glow-id/glow-id.generator";
import { getDb } from "@/infrastructure/db/client";
import type { DbExecutor } from "@/infrastructure/db/types";
import {
  getPublicLookPage,
  portfolioPath,
} from "@/modules/looks/looks.service";
import {
  getPublicService,
  listPublicServices,
} from "@/modules/services/services.service";
import { DEFAULT_PAGE_SIZE } from "@/server/http/pagination";
import {
  isOwnPublicPortfolioImage,
  retireUnusedPortfolioImage,
} from "@/modules/media/media.service";
import { mediaAccessPath } from "@/modules/media/portfolio-media.service";
import {
  NotFoundError,
  ProfileIncompleteError,
  ValidationError,
} from "@/shared/errors";

import { professionalSlugUrl, publicProfileUrl } from "@/server/urls";

import { listActiveLocations } from "./locations.repository";
import { toPublicLocationDto } from "./locations.service";
import type {
  MyProfessionalOnboardingDto,
  ProfessionalProfileDto,
  PublicProfessionalProfileDto,
} from "./professionals.dto";
import {
  computeBookingReadiness,
  computeOnboarding,
} from "./professionals.onboarding";
import {
  countOnboardingFacts,
  findProfessionalProfile,
  findOwnProfessionalCard,
  findPublicProfessional,
  insertProfessionalProfileIfAbsent,
  updateProfessionalProfile,
  type BookingScope,
  type OnboardingCounts,
  type ProfessionalProfileRow,
} from "./professionals.repository";
import type { UpdateProfessionalProfileInput } from "./professionals.schemas";
import { listMemberships } from "./world-membership.repository";

/** Initial zone until the professional sets theirs; a real one is needed before bookings. */
const DEFAULT_TIMEZONE = "UTC";

/**
 * Used by identity provisioning, inside its transaction. Idempotent. The slug
 * follows the GlowID when it fits the vanity URL format. Otherwise use the
 * reserved professional slug namespace.
 */
export async function ensureProfessionalProfile(
  db: DbExecutor,
  user: { id: string; name: string },
  glowId: string,
): Promise<void> {
  const displayName = user.name.trim().slice(0, 80) || "StyleUp professional";
  const preferredSlug = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(glowId) ? glowId : null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const slug =
      attempt === 0 && preferredSlug
        ? preferredSlug
        : `pro-${generateGlowId()}`;
    await insertProfessionalProfileIfAbsent(db, {
      userId: user.id,
      slug,
      displayName,
      timezone: DEFAULT_TIMEZONE,
    });
    if (await findProfessionalProfile(db, user.id)) return;
  }
  throw new Error("could not allocate a professional slug");
}

function onboardingFor(
  row: Pick<ProfessionalProfileRow, "displayName" | "bio" | "isPublic">,
  emailVerified: boolean,
  facts: OnboardingCounts,
) {
  return computeOnboarding({
    ...facts,
    displayName: row.displayName,
    bio: row.bio,
    emailVerified,
    isPublished: row.isPublic,
  });
}

/** The owner's photo, shown only while it is still a public portfolio image. */
async function ownerAvatar(
  db: DbExecutor,
  row: ProfessionalProfileRow,
): Promise<ProfessionalProfileDto["avatar"]> {
  const id = row.avatarMediaId;
  if (!id || !(await isOwnPublicPortfolioImage(db, row.userId, id)))
    return null;
  return { mediaId: id, accessUrl: mediaAccessPath(id) };
}

function toDto(
  row: ProfessionalProfileRow,
  glowId: string,
  onboarding: ProfessionalProfileDto["onboarding"],
  avatar: ProfessionalProfileDto["avatar"],
): ProfessionalProfileDto {
  return {
    glowId,
    slug: row.slug,
    displayName: row.displayName,
    bio: row.bio,
    businessName: row.businessName,
    websiteUrl: row.websiteUrl,
    timezone: row.timezone,
    isPublic: row.isPublic,
    shareUrl: publicProfileUrl(glowId),
    slugUrl: professionalSlugUrl(row.slug),
    avatar,
    onboarding,
  };
}

export async function getMyProfessionalProfile(
  user: { id: string; emailVerified: boolean },
  glowId: string,
): Promise<ProfessionalProfileDto> {
  const db = getDb();
  const row = await findProfessionalProfile(db, user.id);
  if (!row) throw new NotFoundError();
  const facts = await countOnboardingFacts(db, row.id);
  return toDto(
    row,
    glowId,
    onboardingFor(row, user.emailVerified, facts),
    await ownerAvatar(db, row),
  );
}

export async function getMyProfessionalOnboarding(
  user: { id: string; emailVerified: boolean },
  scope: BookingScope = {},
): Promise<MyProfessionalOnboardingDto> {
  const db = getDb();
  const row = await findProfessionalProfile(db, user.id);
  if (!row) throw new NotFoundError();
  const facts = await countOnboardingFacts(db, row.id, scope);
  return {
    ...onboardingFor(row, user.emailVerified, facts),
    booking: computeBookingReadiness({ ...facts, isPublished: row.isPublic }),
  };
}

export async function updateMyProfessionalProfile(
  user: { id: string; emailVerified: boolean },
  glowId: string,
  patch: UpdateProfessionalProfileInput,
): Promise<ProfessionalProfileDto> {
  return getDb().transaction(async (tx) => {
    // Serialize profile edits so a concurrent edit cannot invalidate publishing.
    const current = await findProfessionalProfile(tx, user.id, {
      forUpdate: true,
    });
    if (!current) throw new NotFoundError();
    const next = { ...current, ...patch };
    const facts = await countOnboardingFacts(tx, current.id);
    const onboarding = onboardingFor(next, user.emailVerified, facts);
    if (next.isPublic && !onboarding.canPublish) {
      throw new ProfileIncompleteError(
        onboarding.steps
          .filter((step) => step.requiredForPublish && !step.done)
          .map((step) => ({
            path: step.key,
            message: "Complete this step before publishing",
          })),
      );
    }

    if (
      patch.avatarMediaId &&
      !(await isOwnPublicPortfolioImage(tx, user.id, patch.avatarMediaId, true))
    ) {
      throw new ValidationError([
        {
          path: "avatarMediaId",
          message: "Use a verified public portfolio image you uploaded",
        },
      ]);
    }
    // A replaced or removed photo is retired unless a Look or booking uses it.
    if (
      patch.avatarMediaId !== undefined &&
      current.avatarMediaId &&
      current.avatarMediaId !== patch.avatarMediaId
    ) {
      await retireUnusedPortfolioImage(tx, user.id, current.avatarMediaId);
    }

    const row = await updateProfessionalProfile(tx, user.id, patch);
    if (!row) throw new NotFoundError();
    return toDto(row, glowId, onboarding, await ownerAvatar(tx, row));
  });
}

function withPublicProfessional<T>(
  identifier: string,
  read: (
    tx: DbExecutor,
    row: NonNullable<Awaited<ReturnType<typeof findPublicProfessional>>>,
  ) => Promise<T>,
) {
  return getDb().transaction(
    async (tx) => {
      const row = await findPublicProfessional(tx, identifier);
      // Unpublished, disabled and unknown profiles look identical.
      if (!row) throw new NotFoundError();
      return read(tx, row);
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

type ProfessionalCard = NonNullable<
  Awaited<ReturnType<typeof findPublicProfessional>>
>;

export function getPublicProfessionalProfile(
  identifier: string,
): Promise<PublicProfessionalProfileDto> {
  return withPublicProfessional(identifier, (tx, row) =>
    buildPublicProfile(tx, row, false),
  );
}

/**
 * The owner's own public page as clients would see it, even while hidden.
 * Booking stays closed in the preview until the page is published.
 */
export function getMyProfessionalPreview(user: { id: string }) {
  return getDb().transaction(
    async (tx) => {
      const row = await findOwnProfessionalCard(tx, user.id);
      if (!row) throw new NotFoundError();
      return {
        ...(await buildPublicProfile(tx, row, true)),
        preview: { isPublic: row.isPublic },
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

async function buildPublicProfile(
  tx: DbExecutor,
  row: ProfessionalCard,
  ownerPreview: boolean,
): Promise<PublicProfessionalProfileDto> {
  const memberships = await listMemberships(tx, row.id);
  const locations = await listActiveLocations(tx, row.id);
  const services = await listPublicServices(tx, row.id, {
    limit: DEFAULT_PAGE_SIZE,
  });
  const portfolio = await getPublicLookPage(tx, {
    professionalId: row.id,
    ownerPreview,
    limit: 3,
  });
  const facts = await countOnboardingFacts(tx, row.id);
  const booking = computeBookingReadiness({
    ...facts,
    isPublished: row.isPublic,
  });
  const offerings = await publicBookingServices(
    tx,
    row,
    services.items,
    booking.ready,
  );
  return {
    type: "PROFESSIONAL",
    glowId: row.glowId,
    slug: row.slug,
    displayName: row.displayName,
    bio: row.bio,
    businessName: row.businessName,
    websiteUrl: row.websiteUrl,
    timezone: row.timezone,
    shareUrl: publicProfileUrl(row.glowId),
    slugUrl: professionalSlugUrl(row.slug),
    avatar: row.avatarId ? { accessUrl: mediaAccessPath(row.avatarId) } : null,
    worlds: memberships
      .filter((world) => world.bookingEnabled || world.contentEnabled)
      .map((world) => ({
        slug: world.slug,
        name: world.name,
        bookingEnabled: world.bookingEnabled,
      })),
    locations: locations.map(toPublicLocationDto),
    services: offerings,
    portfolio: { url: portfolioPath(row.glowId), ...portfolio },
    booking: {
      ready: booking.ready,
      nextAvailableAt:
        offerings
          .flatMap((item) =>
            item.booking.nextAvailableAt ? [item.booking.nextAvailableAt] : [],
          )
          .sort()[0] ?? null,
    },
  };
}

async function publicBookingServices(
  tx: DbExecutor,
  profile: { id: string; glowId: string },
  items: PublicServiceDto[],
  ready?: boolean,
) {
  const eligible =
    ready ??
    computeBookingReadiness({
      ...(await countOnboardingFacts(tx, profile.id)),
      isPublished: true,
    }).ready;
  const next = await nextAvailableByService(
    tx,
    eligible
      ? items.map((service) => ({
          professionalId: profile.id,
          serviceId: service.id,
        }))
      : [],
  );
  return items.map((service) => ({
    ...service,
    booking: {
      eligible,
      entryUrl: eligible ? bookingEntryUrl(profile.glowId, service.id) : null,
      nextAvailableAt: next.get(service.id) ?? null,
    },
  }));
}

export function getPublicProfessionalServices(
  identifier: string,
  query: { limit: number; cursor?: string },
) {
  return withPublicProfessional(
    identifier,
    async (tx, { id, glowId, slug, displayName }) => {
      const { items, nextCursor } = await listPublicServices(tx, id, query);
      const services = await publicBookingServices(tx, { id, glowId }, items);
      return {
        items: services.map((service) => ({
          ...service,
          professional: { glowId, slug, displayName },
        })),
        nextCursor,
      };
    },
  );
}

export function getPublicProfessionalService(
  identifier: string,
  serviceId: string,
) {
  return withPublicProfessional(
    identifier,
    async (tx, { id, glowId, slug, displayName }) => {
      const service = await getPublicService(tx, id, serviceId);
      const [offering] = await publicBookingServices(tx, { id, glowId }, [
        service,
      ]);
      return { ...offering!, professional: { glowId, slug, displayName } };
    },
  );
}
