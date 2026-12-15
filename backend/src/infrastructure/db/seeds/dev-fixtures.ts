/**
 * Development-only sample data. NEVER run against production: see
 * scripts/db-seed.ts for the guards. Idempotent (fixed IDs, ON CONFLICT DO
 * NOTHING). Requires the Beauty Worlds seed to have run first.
 *
 * The fixture users have no `accounts` rows, so no password or login exists for
 * them: this seed cannot create credentials. Media keys point at objects that
 * do not exist in R2.
 */
import { eq } from "drizzle-orm";

import {
  beautyWorlds,
  bookings,
  bookingStatusHistory,
  clientProfiles,
  glowIds,
  lookMedia,
  looks,
  lookServices,
  mediaAssets,
  professionalLocations,
  professionalProfiles,
  professionalWorlds,
  services,
  users,
  workingHours,
} from "../schema";
import type { Database } from "../types";

const id = (n: number) =>
  `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;

const IDS = {
  clientUser: id(1),
  proUser1: id(2),
  proUser2: id(3),
  pro1: id(11),
  pro2: id(12),
  location1: id(21),
  service1: id(31),
  service2: id(32),
  service3: id(33),
  media1: id(41),
  media2: id(42),
  look1: id(51),
  look2: id(52),
  booking1: id(61),
} as const;

export async function seedDevFixtures(db: Database): Promise<void> {
  const [hair] = await db
    .select({ id: beautyWorlds.id })
    .from(beautyWorlds)
    .where(eq(beautyWorlds.slug, "hair"))
    .limit(1);
  if (!hair) throw new Error("Seed the Beauty Worlds first (npm run db:seed).");

  await db.transaction(async (tx) => {
    await tx
      .insert(users)
      .values([
        {
          id: IDS.clientUser,
          name: "Sample Client",
          email: "client@example.com",
          role: "CLIENT",
        },
        {
          id: IDS.proUser1,
          name: "Sample Barber",
          email: "barber@example.com",
          role: "PROFESSIONAL",
        },
        {
          id: IDS.proUser2,
          name: "Sample Stylist",
          email: "stylist@example.com",
          role: "PROFESSIONAL",
        },
      ])
      .onConflictDoNothing();

    await tx
      .insert(glowIds)
      .values([
        { userId: IDS.clientUser, glowId: "sample-client" },
        { userId: IDS.proUser1, glowId: "sample-barber" },
        { userId: IDS.proUser2, glowId: "sample-stylist" },
      ])
      .onConflictDoNothing();

    await tx
      .insert(clientProfiles)
      .values({ userId: IDS.clientUser, displayName: "Sample Client" })
      .onConflictDoNothing();

    await tx
      .insert(professionalProfiles)
      .values([
        {
          id: IDS.pro1,
          userId: IDS.proUser1,
          slug: "sample-barber",
          displayName: "Sample Barber",
          bio: "Fades, tapers and beard work.",
          businessName: "Sample Barbershop",
          timezone: "Europe/London",
          isPublic: true,
        },
        {
          id: IDS.pro2,
          userId: IDS.proUser2,
          slug: "sample-stylist",
          displayName: "Sample Stylist",
          timezone: "Europe/London",
          isPublic: true,
        },
      ])
      .onConflictDoNothing();

    await tx
      .insert(professionalWorlds)
      .values([
        { professionalId: IDS.pro1, worldId: hair.id },
        { professionalId: IDS.pro2, worldId: hair.id },
      ])
      .onConflictDoNothing();

    await tx
      .insert(professionalLocations)
      .values({
        id: IDS.location1,
        professionalId: IDS.pro1,
        label: "Main shop",
        city: "London",
        countryCode: "GB",
        latitude: 51.5074,
        longitude: -0.1278,
        isPrimary: true,
      })
      .onConflictDoNothing();

    await tx
      .insert(services)
      .values([
        {
          id: IDS.service1,
          professionalId: IDS.pro1,
          worldId: hair.id,
          name: "Skin fade",
          priceMinor: 3000,
          currency: "GBP",
          durationMinutes: 45,
        },
        {
          id: IDS.service2,
          professionalId: IDS.pro1,
          worldId: hair.id,
          name: "Fade and beard trim",
          priceMinor: 4000,
          currency: "GBP",
          durationMinutes: 60,
        },
        {
          id: IDS.service3,
          professionalId: IDS.pro2,
          worldId: hair.id,
          name: "Cut and blow-dry",
          priceMinor: 5500,
          currency: "GBP",
          durationMinutes: 60,
        },
      ])
      .onConflictDoNothing();

    // Monday to Friday, with a lunch break.
    await tx
      .insert(workingHours)
      .values(
        [1, 2, 3, 4, 5].flatMap((dayOfWeek) => [
          {
            id: id(100 + dayOfWeek * 2),
            professionalId: IDS.pro1,
            dayOfWeek,
            startTime: "09:00",
            endTime: "13:00",
          },
          {
            id: id(101 + dayOfWeek * 2),
            professionalId: IDS.pro1,
            dayOfWeek,
            startTime: "14:00",
            endTime: "18:00",
          },
        ]),
      )
      .onConflictDoNothing();

    const now = new Date();
    await tx
      .insert(mediaAssets)
      .values(
        [IDS.media1, IDS.media2].map((mediaId, index) => ({
          id: mediaId,
          ownerId: IDS.proUser1,
          status: "verified" as const,
          visibility: "public" as const,
          storageKey: `dev-fixtures/look-${index + 1}.jpg`,
          mimeType: "image/jpeg",
          sizeBytes: 250_000,
          width: 1080,
          height: 1350,
          verifiedAt: now,
        })),
      )
      .onConflictDoNothing();

    await tx
      .insert(looks)
      .values([
        {
          id: IDS.look1,
          publicId: "devfixture-look-1",
          professionalId: IDS.pro1,
          worldId: hair.id,
          title: "Low skin fade",
          status: "published",
          publishedAt: now,
        },
        {
          id: IDS.look2,
          publicId: "devfixture-look-2",
          professionalId: IDS.pro1,
          worldId: hair.id,
          title: "Mid taper with beard",
          status: "published",
          publishedAt: now,
        },
      ])
      .onConflictDoNothing();

    await tx
      .insert(lookMedia)
      .values([
        { lookId: IDS.look1, mediaId: IDS.media1 },
        { lookId: IDS.look2, mediaId: IDS.media2 },
      ])
      .onConflictDoNothing();

    await tx
      .insert(lookServices)
      .values([
        {
          lookId: IDS.look1,
          serviceId: IDS.service1,
          professionalId: IDS.pro1,
          worldId: hair.id,
        },
        {
          lookId: IDS.look2,
          serviceId: IDS.service2,
          professionalId: IDS.pro1,
          worldId: hair.id,
        },
      ])
      .onConflictDoNothing();

    // One confirmed booking a week from now at 10:00 UTC.
    const startsAt = new Date(now);
    startsAt.setUTCDate(startsAt.getUTCDate() + 7);
    startsAt.setUTCHours(10, 0, 0, 0);
    const endsAt = new Date(startsAt.getTime() + 45 * 60_000);

    const inserted = await tx
      .insert(bookings)
      .values({
        id: IDS.booking1,
        clientUserId: IDS.clientUser,
        professionalId: IDS.pro1,
        serviceId: IDS.service1,
        worldId: hair.id,
        locationId: IDS.location1,
        lookId: IDS.look1,
        status: "confirmed",
        startsAt,
        endsAt,
        serviceName: "Skin fade",
        serviceDurationMinutes: 45,
        priceMinor: 3000,
        currency: "GBP",
      })
      .onConflictDoNothing()
      .returning({ id: bookings.id });

    if (inserted.length > 0) {
      await tx.insert(bookingStatusHistory).values([
        { bookingId: IDS.booking1, fromStatus: null, toStatus: "pending" },
        {
          bookingId: IDS.booking1,
          fromStatus: "pending",
          toStatus: "confirmed",
        },
      ]);
    }
  });
}
