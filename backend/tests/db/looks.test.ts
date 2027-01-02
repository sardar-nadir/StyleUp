import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import * as feedRoute from "@/app/api/v1/feed/route";
import * as lookRoute from "@/app/api/v1/looks/[lookId]/route";
import * as looksRoute from "@/app/api/v1/looks/route";
import * as profileRoute from "@/app/api/v1/professionals/[identifier]/route";
import * as portfolioRoute from "@/app/api/v1/professionals/[identifier]/portfolio/route";
import * as ownLooksRoute from "@/app/api/v1/professionals/me/looks/route";
import * as ownProfileRoute from "@/app/api/v1/professionals/me/route";
import * as worldsRoute from "@/app/api/v1/professionals/me/worlds/route";
import { mediaEnvSchema } from "@/config/env/schemas";
import { seedBeautyWorlds } from "@/infrastructure/db/seeds/beauty-worlds";
import type { AuthUser } from "@/modules/auth/authorization";
import { createMediaService } from "@/modules/media/media.service";

import { api, json, markVerified, register } from "./app";
import {
  closePool,
  dbEnabled,
  getPool,
  getTestDb,
  insertBooking,
  insertLocation,
  insertService,
  insertUser,
  resetData,
} from "./helpers";
import { TestStorage } from "./media-storage";

const base = "/api/v1/looks";
const professionals = "/api/v1/professionals/";
const requestId = "look-media-test";
let png: Buffer;

const makeLook = (cookie: string, body: Record<string, unknown> = {}) =>
  api(looksRoute.POST, "POST", base, {
    cookie,
    body: { title: "Textured crop", world: "hair", ...body },
  });
const patchLook = (cookie: string, lookId: string, body: object) =>
  api(lookRoute.PATCH, "PATCH", base + "/" + lookId, {
    cookie,
    params: { lookId },
    body,
  });
const getLook = (lookId: string, cookie?: string) =>
  api(lookRoute.GET, "GET", base + "/" + lookId, {
    cookie,
    params: { lookId },
  });
const archive = (cookie: string, lookId: string) =>
  api(lookRoute.DELETE, "DELETE", base + "/" + lookId, {
    cookie,
    params: { lookId },
  });
const feed = (query = "") => api(feedRoute.GET, "GET", "/api/v1/feed" + query);
const portfolio = (identifier: string, query = "") =>
  api(
    portfolioRoute.GET,
    "GET",
    professionals + identifier + "/portfolio" + query,
    { params: { identifier } },
  );
const profile = (identifier: string) =>
  api(profileRoute.GET, "GET", professionals + identifier, {
    params: { identifier },
  });

async function pro({ verified = true, published = true } = {}) {
  const account = await register("PROFESSIONAL");
  expect(account.status).toBe(200);
  if (verified) await markVerified(account.email);
  if (published) {
    const response = await api(
      ownProfileRoute.PATCH,
      "PATCH",
      professionals + "me",
      {
        cookie: account.cookie,
        body: { bio: "Barber", isPublic: true },
      },
    );
    expect(response.status).toBe(200);
  }
  const {
    rows: [row],
  } = await getPool().query<{
    id: string;
    profileId: string;
    slug: string;
    glowId: string;
  }>(
    'SELECT u.id, p.id AS "profileId", p.slug, g.glow_id AS "glowId" FROM users u JOIN professional_profiles p ON p.user_id=u.id JOIN glow_ids g ON g.user_id=u.id WHERE u.email=$1',
    [account.email],
  );
  if (!row) throw new Error("Professional missing");
  return {
    ...account,
    ...row,
    role: "PROFESSIONAL" as const,
    emailVerified: verified,
  };
}

async function join(cookie: string, world = "hair"): Promise<string> {
  const response = await api(
    worldsRoute.POST,
    "POST",
    professionals + "me/worlds",
    { cookie, body: { world } },
  );
  expect(response.status).toBe(201);
  return (await json(response)).data.id;
}

function mediaHarness() {
  const storage = new TestStorage();
  const media = createMediaService({
    storage: () => storage,
    database: getTestDb,
    getLimits: () => mediaEnvSchema.parse({}),
  });
  return {
    media,
    async upload(
      user: AuthUser,
      {
        visibility = "public",
        pending = false,
      }: {
        visibility?: "public" | "private";
        pending?: boolean;
      } = {},
    ) {
      const { asset, upload } = await media.authorizeUpload(
        user,
        {
          contentType: "image/png",
          sizeBytes: png.length,
          purpose:
            user.role === "CLIENT" ? "appointment_reference" : "portfolio",
          visibility,
        },
        requestId,
      );
      if (!pending) {
        storage.objects.set(new URL(upload.url).pathname.slice(1), {
          contentType: "image/png",
          bytes: png,
        });
        expect(
          (await media.completeUpload(user, asset.id, requestId)).status,
        ).toBe("verified");
      }
      return asset.id;
    },
  };
}

async function publish(cookie: string, fields: Record<string, unknown>) {
  const created = await makeLook(cookie, fields);
  expect(created.status).toBe(201);
  const { data } = await json(created);
  const published = await patchLook(cookie, data.id, { status: "published" });
  expect(published.status).toBe(200);
  return (await json(published)).data;
}

describe.skipIf(!dbEnabled)("Phase 04B Looks, portfolios and GlowFeed", () => {
  beforeAll(async () => {
    png = await sharp({
      create: { width: 48, height: 32, channels: 3, background: "#53799b" },
    })
      .png()
      .toBuffer();
  });
  beforeEach(async () => {
    await resetData();
    await seedBeautyWorlds(getTestDb());
  });
  afterAll(closePool);

  it("creates a draft, publishes ordered images, returns an authorized share URL and unpublishes", async () => {
    const owner = await pro();
    await join(owner.cookie);
    const { upload, media } = mediaHarness();
    const images = [await upload(owner), await upload(owner)];
    const creation = await makeLook(owner.cookie, {
      mediaIds: images,
      description: "A short textured cut",
    });
    expect(creation.status).toBe(201);
    const { data: draft } = await json(creation);
    expect(draft).toMatchObject({
      status: "draft",
      publishedAt: null,
      mediaIds: images,
      serviceIds: [],
    });
    expect((await getLook(draft.publicId)).status).toBe(404);
    expect((await getLook(draft.id, owner.cookie)).status).toBe(200);
    const mine = await api(
      ownLooksRoute.GET,
      "GET",
      professionals + "me/looks",
      { cookie: owner.cookie },
    );
    expect((await json(mine)).data).toMatchObject([{ id: draft.id }]);
    expect(
      (await patchLook(owner.cookie, draft.id, { status: "published" })).status,
    ).toBe(200);
    const { data: live } = await json(await getLook(draft.publicId));
    expect(new URL(live.shareUrl).pathname).toBe(base + "/" + draft.publicId);
    expect(live).not.toHaveProperty("id");
    expect(live).not.toHaveProperty("mediaIds");
    expect(live.images.map(({ id }: { id: string }) => id)).toEqual(images);
    expect(live.images[0].accessUrl).toBe("/api/v1/media/" + images[0]);
    expect((await media.getMedia(null, images[0]!)).download?.url).toContain(
      "/verified/",
    );
    expect(live.booking).toEqual({
      eligible: false,
      nextAvailableAt: null,
      upcomingSlots: [],
    });
    expect(
      (await patchLook(owner.cookie, draft.id, { status: "draft" })).status,
    ).toBe(200);
    expect((await getLook(draft.publicId)).status).toBe(404);
  });

  it("keeps the cover framing with its photo and shows the professional's photo", async () => {
    const owner = await pro();
    await join(owner.cookie);
    const { upload } = mediaHarness();
    const [first, second, avatar] = [
      await upload(owner),
      await upload(owner),
      await upload(owner),
    ];
    const coverCrop = { x: 0.5, y: 0.25, zoom: 1.4 };
    const look = await publish(owner.cookie, { mediaIds: [first], coverCrop });
    expect(look.coverCrop).toEqual(coverCrop);
    const card = async () => (await json(await feed())).data[0];
    expect(await card()).toMatchObject({
      coverCrop,
      professional: { profileImage: null },
    });

    // Other edits keep it; new photos without a framing start afresh.
    await patchLook(owner.cookie, look.id, { title: "Softer crop" });
    expect((await card()).coverCrop).toEqual(coverCrop);
    await patchLook(owner.cookie, look.id, { mediaIds: [second] });
    expect((await card()).coverCrop).toBeNull();

    for (const bad of [
      { ...coverCrop, x: 1.1 },
      { ...coverCrop, y: -0.1 },
      { ...coverCrop, zoom: 9 },
      { ...coverCrop, extra: 1 },
      { x: 0.5, y: 0.5 },
    ])
      expect(
        (await patchLook(owner.cookie, look.id, { coverCrop: bad })).status,
      ).toBe(422);

    expect(
      (
        await api(ownProfileRoute.PATCH, "PATCH", professionals + "me", {
          cookie: owner.cookie,
          body: { avatarMediaId: avatar },
        })
      ).status,
    ).toBe(200);
    expect((await card()).professional.profileImage).toEqual({
      accessUrl: "/api/v1/media/" + avatar,
    });
    // A photo that is no longer public is not offered.
    await getPool().query(
      "UPDATE media_assets SET visibility='private' WHERE id=$1",
      [avatar],
    );
    expect((await card()).professional.profileImage).toBeNull();
  });

  it("enforces verified professional roles, ownership, membership, and live content capability", async () => {
    const owner = await pro();
    const stranger = await pro();
    const unverified = await pro({ verified: false, published: false });
    const client = await register("CLIENT");
    await markVerified(client.email);
    expect((await makeLook(client.cookie)).status).toBe(403);
    expect((await makeLook(unverified.cookie)).status).toBe(403);
    expect((await makeLook(owner.cookie)).status).toBe(409);
    await join(owner.cookie);
    const response = await makeLook(owner.cookie);
    const id = (await json(response)).data.id;
    expect(
      (await patchLook(owner.cookie, id, { status: "published" })).status,
    ).toBe(422);
    expect(
      (await patchLook(stranger.cookie, id, { title: "Takeover" })).status,
    ).toBe(404);
    expect((await archive(stranger.cookie, id)).status).toBe(404);
    expect((await getLook(id, stranger.cookie)).status).toBe(404);
    expect(
      (
        await patchLook(owner.cookie, id, {
          professionalId: stranger.profileId,
        })
      ).status,
    ).toBe(422);
    const photo = await mediaHarness().upload(owner);
    await getPool().query(
      "UPDATE beauty_worlds SET content_enabled = false WHERE slug = 'hair'",
    );
    expect((await makeLook(owner.cookie, { mediaIds: [photo] })).status).toBe(
      409,
    );
    expect(
      (
        await patchLook(owner.cookie, id, {
          status: "published",
          mediaIds: [photo],
        })
      ).status,
    ).toBe(409);
  });

  it("rejects unverified, foreign and private inputs, and hides a Look that loses all eligible images", async () => {
    const owner = await pro();
    const stranger = await pro();
    const client: AuthUser = {
      id: await insertUser("CLIENT"),
      role: "CLIENT",
      emailVerified: true,
    };
    await join(owner.cookie);
    const { upload, media } = mediaHarness();
    const invalid = [
      await upload(owner, { visibility: "private" }),
      await upload(owner, { pending: true }),
      await upload(stranger),
      await upload(client, { visibility: "private" }),
    ];
    for (const id of invalid) {
      const response = await makeLook(owner.cookie, { mediaIds: [id] });
      expect(response.status).toBe(422);
      expect((await json(response)).error.details[0].path).toBe("mediaIds");
    }
    const first = await upload(owner);
    const second = await upload(owner);
    const look = await publish(owner.cookie, { mediaIds: [first, second] });
    expect(
      (await patchLook(owner.cookie, look.id, { mediaIds: [invalid[0]] }))
        .status,
    ).toBe(422);
    await media.deleteMedia(owner, first, requestId);
    expect(
      (await json(await getLook(look.publicId))).data.images,
    ).toMatchObject([{ id: second }]);
    await media.deleteMedia(owner, second, requestId);
    expect((await getLook(look.publicId)).status).toBe(404);
    expect((await json(await feed())).data).toEqual([]);
    expect(
      (await json(await getLook(look.id, owner.cookie))).data.mediaIds,
    ).toEqual([first, second]);
  });

  it("checks service matching and derives booking eligibility from the live profile and service", async () => {
    const owner = await pro();
    const other = await pro();
    const hair = await join(owner.cookie);
    await join(other.cookie);
    await getPool().query(
      "UPDATE beauty_worlds SET content_enabled = true WHERE slug = 'nails'",
    );
    const nails = await join(owner.cookie, "nails");
    const wrongWorld = await insertService(owner.profileId, nails);
    const wrongOwner = await insertService(other.profileId, hair);
    const eligible = await insertService(owner.profileId, hair);
    const inactive = await insertService(owner.profileId, hair);
    await getPool().query(
      "UPDATE services SET is_active = false WHERE id = $1",
      [inactive],
    );
    const image = await mediaHarness().upload(owner);
    expect(
      (
        await makeLook(owner.cookie, {
          world: "nails",
          mediaIds: [image],
          serviceIds: [wrongWorld],
        })
      ).status,
    ).toBe(422);
    for (const id of [wrongWorld, wrongOwner, inactive]) {
      expect(
        (await makeLook(owner.cookie, { mediaIds: [image], serviceIds: [id] }))
          .status,
      ).toBe(422);
    }
    const look = await publish(owner.cookie, {
      mediaIds: [image],
      serviceIds: [eligible],
    });
    expect(look.services[0]).toMatchObject({
      id: eligible,
      priceMinor: 2500,
      currency: "GBP",
      durationMinutes: 30,
      booking: { eligible: false, nextAvailableAt: null },
    });
    const location = await insertLocation(owner.profileId);
    const secondLocation = await insertLocation(owner.profileId);
    await getPool().query(
      "INSERT INTO working_hours (professional_id, day_of_week, start_time, end_time) VALUES ($1,3,'09:00','17:00')",
      [owner.profileId],
    );
    const { booking } = (await json(await getLook(look.publicId))).data;
    expect(booking).toMatchObject({
      eligible: true,
      nextAvailableAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
    expect(booking.upcomingSlots).toHaveLength(2);
    const [first, second] = booking.upcomingSlots;
    expect(first.startsAt).toBe(booking.nextAvailableAt);
    expect(Date.parse(second.startsAt)).toBeGreaterThan(
      Date.parse(first.startsAt),
    );
    for (const slot of [first, second]) {
      expect(slot.serviceId).toBe(eligible);
      expect([location, secondLocation]).toContain(slot.locationId);
      expect(slot.timezone).toEqual(expect.any(String));
    }
    expect((await json(await feed())).data).toMatchObject([
      { publicId: look.publicId, booking: { upcomingSlots: [first, second] } },
    ]);
    await insertBooking(
      {
        clientId: await insertUser("CLIENT"),
        professionalId: owner.profileId,
        serviceId: eligible,
        worldId: hair,
        locationId: first.locationId,
      },
      first.startsAt,
      { status: "confirmed" },
    );
    const refreshed = (await json(await feed())).data[0].booking.upcomingSlots;
    expect(refreshed).toHaveLength(2);
    expect(Date.parse(refreshed[0].startsAt)).toBeGreaterThan(
      Date.parse(first.startsAt),
    );
    await getPool().query(
      "UPDATE beauty_worlds SET booking_enabled = false WHERE id = $1",
      [hair],
    );
    expect((await json(await getLook(look.publicId))).data.booking).toEqual({
      eligible: false,
      nextAvailableAt: null,
      upcomingSlots: [],
    });
    await getPool().query(
      "UPDATE services SET is_active = false WHERE id = $1",
      [eligible],
    );
    expect((await json(await getLook(look.publicId))).data.services).toEqual(
      [],
    );
    expect(
      (await json(await getLook(look.id, owner.cookie))).data.serviceIds,
    ).toEqual([eligible]);
  });

  it("pages feed with precise timestamps, filters and hides unlisted, disabled and private profiles", async () => {
    const owner = await pro();
    const other = await pro();
    await join(owner.cookie);
    await getPool().query(
      "UPDATE beauty_worlds SET content_enabled = true WHERE slug = 'nails'",
    );
    await join(other.cookie, "nails");
    const { upload } = mediaHarness();
    const a = await upload(owner);
    const b = await upload(other);
    const first = await publish(owner.cookie, { mediaIds: [a] });
    const second = await publish(owner.cookie, { mediaIds: [a] });
    const unlisted = await publish(owner.cookie, {
      mediaIds: [a],
      visibility: "unlisted",
    });
    const otherLook = await publish(other.cookie, {
      world: "nails",
      mediaIds: [b],
    });
    for (const [id, timestamp] of [
      [first.id, "2031-01-01T00:00:00.123456Z"],
      [second.id, "2031-01-01T00:00:00.123455Z"],
    ]) {
      await getPool().query(
        "UPDATE looks SET published_at = $2 WHERE id = $1",
        [id, timestamp],
      );
    }
    const p1 = await json(
      await feed(
        "?limit=1&world=HAIR&professional=" + owner.glowId.toUpperCase(),
      ),
    );
    const p2 = await json(
      await feed("?limit=1&world=hair&cursor=" + p1.meta.nextCursor),
    );
    expect(
      p1.data.map(({ publicId }: { publicId: string }) => publicId),
    ).toEqual([first.publicId]);
    expect(
      p2.data.map(({ publicId }: { publicId: string }) => publicId),
    ).toEqual([second.publicId]);
    expect(p2.meta.nextCursor).toBeNull();
    expect(
      (await json(await api(looksRoute.GET, "GET", base + "?world=nails")))
        .data,
    ).toMatchObject([{ publicId: otherLook.publicId }]);
    expect((await getLook(unlisted.publicId)).status).toBe(200);
    const port = await json(await portfolio(owner.slug, "?limit=1"));
    expect(port.data).toMatchObject([{ publicId: first.publicId }]);
    expect(port.meta.nextCursor).toBeTruthy();
    const preview = (await json(await profile(owner.slug))).data.portfolio;
    expect(
      preview.items.map(({ publicId }: { publicId: string }) => publicId),
    ).toEqual([first.publicId, second.publicId]);
    await getPool().query(
      "UPDATE users SET status = 'disabled', disabled_at = now() WHERE id = $1",
      [owner.id],
    );
    expect((await getLook(first.publicId)).status).toBe(404);
    expect((await portfolio(owner.slug)).status).toBe(404);
    expect((await json(await feed())).data).toMatchObject([
      { publicId: otherLook.publicId },
    ]);
    await getPool().query(
      "UPDATE professional_profiles SET is_public = false WHERE id = $1",
      [other.profileId],
    );
    expect((await json(await feed())).data).toEqual([]);
    expect((await getLook(otherLook.publicId)).status).toBe(404);
  });

  it("archives without breaking booking and reference integrity", async () => {
    const owner = await pro();
    const worldId = await join(owner.cookie);
    const asset = await mediaHarness().upload(owner);
    const serviceId = await insertService(owner.profileId, worldId);
    const item = await publish(owner.cookie, {
      mediaIds: [asset],
      serviceIds: [serviceId],
    });
    await insertBooking(
      {
        clientId: await insertUser("CLIENT"),
        professionalId: owner.profileId,
        serviceId,
        worldId,
        locationId: await insertLocation(owner.profileId),
      },
      "2031-01-01T10:00:00Z",
    );
    await getPool().query("UPDATE bookings SET look_id=$1", [item.id]);
    await getPool().query(
      "INSERT INTO booking_references (booking_id, media_id, look_id, look_title_snapshot) SELECT id, $1, $2, 'Textured crop' FROM bookings",
      [asset, item.id],
    );
    for (const response of [
      await archive(owner.cookie, item.id),
      await archive(owner.cookie, item.id),
    ]) {
      expect((await json(response)).data.status).toBe("archived");
    }
    expect((await getLook(item.publicId)).status).toBe(404);
    expect(
      (await patchLook(owner.cookie, item.id, { status: "published" })).status,
    ).toBe(409);
    expect(
      (await getPool().query("SELECT look_id FROM bookings")).rows,
    ).toEqual([{ look_id: item.id }]);
    expect(
      (
        await getPool().query(
          "SELECT look_id, media_id FROM booking_references",
        )
      ).rows,
    ).toEqual([{ look_id: item.id, media_id: asset }]);
    expect(
      (
        await getPool().query(
          "SELECT action FROM audit_logs WHERE resource_id=$1 AND action='look.archived'",
          [item.id],
        )
      ).rowCount,
    ).toBe(1);
  });
});
