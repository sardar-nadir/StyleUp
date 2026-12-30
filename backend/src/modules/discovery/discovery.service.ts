import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { getDb } from "@/infrastructure/db/client";
import { nextAvailableByService } from "@/modules/availability/booking-availability.service";
import { storedGlowIdSchema } from "@/modules/glow-id/glow-id.schemas";
import {
  getPublicLookPreviews,
  portfolioPath,
} from "@/modules/looks/looks.service";
import { mediaAccessPath } from "@/modules/media/portfolio-media.service";
import { getWorldRow } from "@/modules/worlds/worlds.service";
import {
  buildPage,
  decodeCursor,
  encodeCursor,
} from "@/server/http/pagination";
import {
  bookingEntryUrl,
  professionalSlugUrl,
  publicProfileUrl,
} from "@/server/urls";
import { NotFoundError, ValidationError } from "@/shared/errors";

import {
  discoveryLocations,
  discoveryServices,
  discoveryWorlds,
  hasLocationFilter,
  listDiscoveryCandidates,
} from "./discovery.repository";
import type { DiscoveryQuery } from "./discovery.schemas";

const cursorSchema = z.tuple([z.number(), storedGlowIdSchema]);

export function discoverProfessionals(query: DiscoveryQuery) {
  const after = query.cursor
    ? decodeCursor(query.cursor, cursorSchema)
    : undefined;
  return getDb().transaction(
    async (tx) => {
      await tx.execute(sql`SET LOCAL statement_timeout = '5s'`);
      if (query.world) {
        try {
          await getWorldRow(query.world, tx);
        } catch (error) {
          if (!(error instanceof NotFoundError)) throw error;
          throw new ValidationError([
            { path: "world", message: "Unknown Beauty World" },
          ]);
        }
      }
      const matches = await listDiscoveryCandidates(tx, query, after);
      const page = buildPage(matches, query.limit, (row) =>
        encodeCursor([row.sortKey, row.glowId]),
      );
      if (!page.items.length) return { items: [], nextCursor: null };

      const ids = page.items.map(({ id }) => id);
      const locations = await discoveryLocations(tx, query, ids);
      const worlds = Map.groupBy(
        await discoveryWorlds(tx, ids),
        (world) => world.professionalId,
      );
      const services = Map.groupBy(
        await discoveryServices(tx, query, page.items),
        (service) => service.professionalId,
      );
      const previews = await getPublicLookPreviews(tx, ids);
      const next = await nextAvailableByService(
        tx,
        page.items.flatMap(({ id, ready }) =>
          ready
            ? (services.get(id) ?? []).map(
                ({ professionalId, id: serviceId }) => ({
                  professionalId,
                  serviceId,
                }),
              )
            : [],
        ),
        hasLocationFilter(query) ? locations.map(({ id }) => id) : undefined,
      );
      const locationsByProfessional = Map.groupBy(
        locations,
        (location) => location.professionalId,
      );
      return {
        items: page.items.map((row) => {
          const offerings = (services.get(row.id) ?? []).map((service) => ({
            id: service.id,
            name: service.name,
            description: service.description,
            world: service.world,
            priceMinor: service.priceMinor,
            currency: service.currency,
            durationMinutes: service.durationMinutes,
            booking: {
              eligible: row.ready,
              entryUrl: row.ready
                ? bookingEntryUrl(row.glowId, service.id)
                : null,
              nextAvailableAt: next.get(service.id) ?? null,
            },
          }));
          return {
            glowId: row.glowId,
            slug: row.slug,
            displayName: row.displayName,
            businessName: row.businessName,
            shareUrl: publicProfileUrl(row.glowId),
            slugUrl: professionalSlugUrl(row.slug),
            profileImage: row.avatarId
              ? { accessUrl: mediaAccessPath(row.avatarId) }
              : null,
            worlds: (worlds.get(row.id) ?? []).map(
              ({ slug, name, bookingEnabled, contentEnabled }) => ({
                slug,
                name,
                bookingEnabled,
                contentEnabled,
              }),
            ),
            locations: (locationsByProfessional.get(row.id) ?? []).map(
              (location) => ({
                id: location.id,
                city: location.city,
                region: location.region,
                countryCode: location.countryCode,
                isPrimary: location.isPrimary,
                ...(location.label === null
                  ? {}
                  : {
                      label: location.label,
                      addressLine1: location.addressLine1,
                      addressLine2: location.addressLine2,
                      postalCode: location.postalCode,
                      latitude: location.latitude,
                      longitude: location.longitude,
                    }),
                distanceKm:
                  location.distance === null
                    ? null
                    : Math.round(location.distance * 1_000) / 1_000,
              }),
            ),
            services: offerings,
            portfolio: {
              url: portfolioPath(row.glowId),
              latest: previews.get(row.id) ?? null,
            },
            booking: {
              ready: row.ready,
              nextAvailableAt:
                offerings
                  .flatMap(({ booking }) =>
                    booking.nextAvailableAt ? [booking.nextAvailableAt] : [],
                  )
                  .sort()[0] ?? null,
            },
            distanceKm:
              row.distance === null
                ? null
                : Math.round(row.distance * 1_000) / 1_000,
          };
        }),
        nextCursor: page.nextCursor,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
