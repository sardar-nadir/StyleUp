import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import * as availability from "@/app/api/v1/professionals/[identifier]/services/[serviceId]/availability/route";
import * as bookings from "@/app/api/v1/bookings/route";
import * as booking from "@/app/api/v1/bookings/[bookingId]/route";
import * as transition from "@/app/api/v1/bookings/[bookingId]/[action]/route";
import * as discovery from "@/app/api/v1/discovery/professionals/route";
import * as feed from "@/app/api/v1/feed/route";
import * as lookRoute from "@/app/api/v1/looks/[lookId]/route";
import * as looksRoute from "@/app/api/v1/looks/route";
import * as portfolio from "@/app/api/v1/professionals/[identifier]/portfolio/route";
import * as profile from "@/app/api/v1/professionals/[identifier]/route";
import * as preview from "@/app/api/v1/professionals/me/preview/route";
import * as ownProfile from "@/app/api/v1/professionals/me/route";
import { mediaEnvSchema } from "@/config/env/schemas";
import { seedBeautyWorlds } from "@/infrastructure/db/seeds/beauty-worlds";
import { createMediaService } from "@/modules/media/media.service";

import { api, json, markVerified, register } from "./app";
import {
  closePool,
  dbEnabled,
  getPool,
  getTestDb,
  insertLocation,
  insertService,
  resetData,
} from "./helpers";
import { TestStorage } from "./media-storage";

const path = "/api/v1/bookings";
let png: Buffer;

async function account(role: "CLIENT" | "PROFESSIONAL") {
  const registration = await register(role);
  expect(registration.status).toBe(200);
  await markVerified(registration.email);
  const {
    rows: [row],
  } = await getPool().query<{ id: string; glowId: string }>(
    'SELECT u.id, g.glow_id AS "glowId" FROM users u JOIN glow_ids g ON g.user_id=u.id WHERE email=$1',
    [registration.email],
  );
  if (!row) throw new Error("Account missing");
  return { ...row, ...registration, role, emailVerified: true };
}

/** A bookable professional (public, Hair, one service, open every day 10–17 UTC) and a client. */
async function setup() {
  const pro = await account("PROFESSIONAL");
  const client = await account("CLIENT");
  const {
    rows: [professional],
  } = await getPool().query<{ id: string; slug: string }>(
    "UPDATE professional_profiles SET is_public=true, bio='Barber', timezone='UTC' WHERE user_id=$1 RETURNING id, slug",
    [pro.id],
  );
  const {
    rows: [world],
  } = await getPool().query<{ id: string }>(
    "SELECT id FROM beauty_worlds WHERE slug='hair'",
  );
  const professionalId = professional!.id;
  await getPool().query(
    "INSERT INTO professional_worlds (professional_id, world_id) VALUES ($1, $2)",
    [professionalId, world!.id],
  );
  const serviceId = await insertService(professionalId, world!.id);
  const locationId = await insertLocation(professionalId);
  await getPool().query(
    "INSERT INTO working_hours (professional_id, day_of_week, start_time, end_time) SELECT $1, day, '10:00', '17:00' FROM generate_series(1, 7) day",
    [professionalId],
  );
  const day = new Date();
  day.setUTCDate(day.getUTCDate() + 2);
  day.setUTCHours(10, 0, 0, 0);
  return {
    pro,
    client,
    identifier: professional!.slug,
    serviceId,
    locationId,
    startsAt: day.toISOString(),
  };
}
type Fixture = Awaited<ReturnType<typeof setup>>;

const create = (f: Fixture, startsAt = f.startsAt) =>
  api(bookings.POST, "POST", path, {
    cookie: f.client.cookie,
    headers: { "idempotency-key": crypto.randomUUID() },
    body: { serviceId: f.serviceId, locationId: f.locationId, startsAt },
  });
const act = (cookie: string, bookingId: string, action: string, body = {}) =>
  api(transition.POST, "POST", `${path}/${bookingId}/${action}`, {
    cookie,
    params: { bookingId, action },
    body,
  });
const read = (cookie: string, bookingId: string) =>
  api(booking.GET, "GET", `${path}/${bookingId}`, {
    cookie,
    params: { bookingId },
  });
const list = (cookie: string, query: string) =>
  api(bookings.GET, "GET", `${path}?${query}`, { cookie });
const openTimes = async (f: Fixture) => {
  const from = f.startsAt;
  const to = new Date(Date.parse(from) + 3_600_000).toISOString();
  const response = await api(
    availability.GET,
    "GET",
    `/api/v1/professionals/${f.identifier}/services/${f.serviceId}/availability?from=${from}&to=${to}&locationId=${f.locationId}`,
    { params: { identifier: f.identifier, serviceId: f.serviceId } },
  );
  return ((await json(response)).data as { startsAt: string }[]).map(
    (slot) => slot.startsAt,
  );
};

describe.skipIf(!dbEnabled)("Professional appointment management", () => {
  beforeAll(async () => {
    png = await sharp({
      create: { width: 40, height: 40, channels: 3, background: "#5a3d2b" },
    })
      .png()
      .toBuffer();
  });
  beforeEach(async () => {
    await resetData();
    await seedBeautyWorlds(getTestDb());
  });
  afterAll(closePool);

  it("names the client to the professional, and nothing more", async () => {
    const f = await setup();
    const created = await create(f);
    expect(created.status).toBe(201);
    const { id } = (await json(created)).data;
    const {
      rows: [profileRow],
    } = await getPool().query<{ displayName: string }>(
      'SELECT display_name AS "displayName" FROM client_profiles WHERE user_id=$1',
      [f.client.id],
    );
    const expected = {
      glowId: f.client.glowId,
      displayName: profileRow!.displayName,
    };

    const seenByPro = (await json(await read(f.pro.cookie, id))).data;
    expect(seenByPro.client).toEqual(expected);
    expect(Object.keys(seenByPro.client).sort()).toEqual([
      "displayName",
      "glowId",
    ]);
    expect(JSON.stringify(seenByPro)).not.toContain(f.client.email);

    const listed = (
      await json(await list(f.pro.cookie, "view=upcoming&status=pending"))
    ).data;
    expect(listed).toHaveLength(1);
    expect(listed[0].client).toEqual(expected);
    // The client sees the same identity on their own booking.
    expect((await json(await read(f.client.cookie, id))).data.client).toEqual(
      expected,
    );
  });

  it("gives the client the street address only once confirmed", async () => {
    const f = await setup();
    await getPool().query(
      "UPDATE professional_locations SET address_line1='12 Bedford Ave', address_line2='Floor 2', postal_code='11211' WHERE id=$1",
      [f.locationId],
    );
    const street = {
      addressLine1: "12 Bedford Ave",
      addressLine2: "Floor 2",
      postalCode: "11211",
    };
    const hidden = { addressLine1: null, addressLine2: null, postalCode: null };
    const location = async (cookie: string, id: string) =>
      (await json(await read(cookie, id))).data.location;

    const created = (await json(await create(f))).data;
    expect(created.location).toMatchObject({ city: "London", ...hidden });
    expect(await location(f.client.cookie, created.id)).toMatchObject(hidden);
    const pending = await json(await list(f.client.cookie, "view=upcoming"));
    expect(pending.data[0].location).toMatchObject(hidden);
    // The professional always sees their own address.
    expect(await location(f.pro.cookie, created.id)).toMatchObject(street);

    expect((await act(f.pro.cookie, created.id, "confirm")).status).toBe(200);
    expect(await location(f.client.cookie, created.id)).toMatchObject(street);
    const confirmed = await json(await list(f.client.cookie, "view=upcoming"));
    expect(confirmed.data[0].location).toMatchObject(street);

    const cancelled = await act(f.client.cookie, created.id, "cancel");
    expect((await json(cancelled)).data.location).toMatchObject(hidden);
  });

  it("declines a request, records the reason and frees the time", async () => {
    const f = await setup();
    const { id } = (await json(await create(f))).data;
    expect(await openTimes(f)).not.toContain(f.startsAt);

    const declined = await act(f.pro.cookie, id, "cancel", {
      reason: "Fully booked that morning",
    });
    expect(declined.status).toBe(200);
    const data = (await json(declined)).data;
    expect(data).toMatchObject({
      status: "cancelled",
      cancellationReason: "Fully booked that morning",
      cancelledByUserId: f.pro.id,
    });
    expect(data.history.map((h: { toStatus: string }) => h.toStatus)).toEqual([
      "pending",
      "cancelled",
    ]);
    expect((await json(await read(f.client.cookie, id))).data.status).toBe(
      "cancelled",
    );
    expect(await openTimes(f)).toContain(f.startsAt);
    // A finished request cannot be confirmed afterwards.
    expect((await act(f.pro.cookie, id, "confirm")).status).toBe(409);
  });

  it("lets exactly one of two simultaneous changes win", async () => {
    const f = await setup();
    // Two confirm taps at once: one confirms, the other is refused.
    const first = (await json(await create(f))).data.id;
    const twice = await Promise.all([
      act(f.pro.cookie, first, "confirm"),
      act(f.pro.cookie, first, "confirm"),
    ]);
    expect(twice.map((r) => r.status).sort()).toEqual([200, 409]);
    const confirmed = (await json(await read(f.pro.cookie, first))).data;
    expect(
      confirmed.history.map((h: { toStatus: string }) => h.toStatus),
    ).toEqual(["pending", "confirmed"]);

    // Confirm and decline at once. Confirm-then-cancel is a valid pair, so either
    // both land in that order or the decline wins and the confirm is refused.
    const later = new Date(Date.parse(f.startsAt) + 3_600_000).toISOString();
    const second = (await json(await create(f, later))).data.id;
    const race = await Promise.all([
      act(f.pro.cookie, second, "confirm"),
      act(f.pro.cookie, second, "cancel", { reason: "Away" }),
    ]);
    const settled = (await json(await read(f.pro.cookie, second))).data;
    const steps = settled.history.map((h: { toStatus: string }) => h.toStatus);
    expect(settled.status).toBe("cancelled");
    expect(steps).toHaveLength(1 + race.filter((r) => r.status === 200).length);
    expect([
      ["pending", "confirmed", "cancelled"],
      ["pending", "cancelled"],
    ]).toContainEqual(steps);
  });

  it("never lets a stale decline cancel a confirmed appointment", async () => {
    const f = await setup();
    const { id } = (await json(await create(f))).data;
    expect((await act(f.pro.cookie, id, "confirm")).status).toBe(200);
    const stale = await act(f.pro.cookie, id, "cancel", {
      expectedStatus: "pending",
    });
    expect(stale.status).toBe(409);
    expect((await json(await read(f.pro.cookie, id))).data.status).toBe(
      "confirmed",
    );
    const cancelled = await act(f.pro.cookie, id, "cancel", {
      expectedStatus: "confirmed",
      reason: "Studio closed",
    });
    expect(cancelled.status).toBe(200);
    expect((await json(cancelled)).data.status).toBe("cancelled");
    expect(
      (await act(f.pro.cookie, id, "cancel", { expectedStatus: "done" }))
        .status,
    ).toBe(422);
  });

  it("refuses completion before the end and changes by the wrong person", async () => {
    const f = await setup();
    const other = await account("PROFESSIONAL");
    const { id } = (await json(await create(f))).data;
    expect((await act(f.client.cookie, id, "confirm")).status).toBe(403);
    expect((await act(other.cookie, id, "confirm")).status).toBe(404);
    expect((await act(f.pro.cookie, id, "complete")).status).toBe(409);
    expect((await act(f.pro.cookie, id, "confirm")).status).toBe(200);
    expect((await act(f.pro.cookie, id, "complete")).status).toBe(409);
    expect((await act(f.pro.cookie, id, "no-show")).status).toBe(409);
    expect((await act(f.client.cookie, id, "complete")).status).toBe(403);
    expect((await read(other.cookie, id)).status).toBe(404);
  });
});

describe.skipIf(!dbEnabled)("Owner preview of a hidden profile", () => {
  beforeAll(async () => {
    png ??= await sharp({
      create: { width: 40, height: 40, channels: 3, background: "#5a3d2b" },
    })
      .png()
      .toBuffer();
  });
  beforeEach(async () => {
    await resetData();
    await seedBeautyWorlds(getTestDb());
  });
  afterAll(closePool);

  async function hiddenWithLook() {
    const f = await setup();
    const storage = new TestStorage();
    const media = createMediaService({
      storage: () => storage,
      database: getTestDb,
      getLimits: () => mediaEnvSchema.parse({}),
    });
    const { asset, upload } = await media.authorizeUpload(
      f.pro,
      {
        contentType: "image/png",
        sizeBytes: png.length,
        purpose: "portfolio",
        visibility: "public",
      },
      "preview-test",
    );
    storage.objects.set(new URL(upload.url).pathname.slice(1), {
      contentType: "image/png",
      bytes: png,
    });
    await media.completeUpload(f.pro, asset.id, "preview-test");
    const look = await api(looksRoute.POST, "POST", "/api/v1/looks", {
      cookie: f.pro.cookie,
      body: { title: "Soft fringe", world: "hair", mediaIds: [asset.id] },
    });
    const lookId = (await json(look)).data.id;
    const published = await api(
      lookRoute.PATCH,
      "PATCH",
      `/api/v1/looks/${lookId}`,
      {
        cookie: f.pro.cookie,
        params: { lookId },
        body: { status: "published" },
      },
    );
    expect(published.status).toBe(200);
    const hidden = await api(
      ownProfile.PATCH,
      "PATCH",
      "/api/v1/professionals/me",
      { cookie: f.pro.cookie, body: { isPublic: false } },
    );
    expect(hidden.status).toBe(200);
    return f;
  }

  const previewOf = (cookie?: string) =>
    api(preview.GET, "GET", "/api/v1/professionals/me/preview", { cookie });

  it("shows the owner their hidden page with booking closed", async () => {
    const f = await hiddenWithLook();
    const response = await previewOf(f.pro.cookie);
    expect(response.status).toBe(200);
    const { data } = await json(response);
    expect(data.glowId).toBe(f.pro.glowId);
    expect(data.preview).toEqual({ isPublic: false });
    expect(data.portfolio.items.map((l: { title: string }) => l.title)).toEqual(
      ["Soft fringe"],
    );
    expect(data.booking.ready).toBe(false);
    expect(
      data.services.every(
        (s: { booking: { eligible: boolean; entryUrl: string | null } }) =>
          !s.booking.eligible && s.booking.entryUrl === null,
      ),
    ).toBe(true);
  });

  it("keeps the hidden page private to everyone else", async () => {
    const f = await hiddenWithLook();
    const params = { identifier: f.pro.glowId };
    for (const cookie of [undefined, f.client.cookie, f.pro.cookie]) {
      expect(
        (
          await api(
            profile.GET,
            "GET",
            `/api/v1/professionals/${f.pro.glowId}`,
            { cookie, params },
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await api(
            portfolio.GET,
            "GET",
            `/api/v1/professionals/${f.pro.glowId}/portfolio`,
            { cookie, params },
          )
        ).status,
      ).toBe(404);
    }
    // The preview switch is internal: a public request cannot turn it on.
    for (const path of ["portfolio", "feed"]) {
      const url =
        path === "feed"
          ? "/api/v1/feed?ownerPreview=true"
          : `/api/v1/professionals/${f.pro.glowId}/portfolio?ownerPreview=true`;
      const response = await api(
        path === "feed" ? feed.GET : portfolio.GET,
        "GET",
        url,
        { params },
      );
      expect(response.status).toBe(422);
    }
    expect((await previewOf()).status).toBe(401);
    expect((await previewOf(f.client.cookie)).status).toBe(403);
    const other = await account("PROFESSIONAL");
    const theirs = (await json(await previewOf(other.cookie))).data;
    expect(theirs.glowId).toBe(other.glowId);
    expect(JSON.stringify(theirs)).not.toContain("Soft fringe");
    const found = await api(
      discovery.GET,
      "GET",
      "/api/v1/discovery/professionals?world=hair",
    );
    expect(JSON.stringify((await json(found)).data)).not.toContain(
      f.pro.glowId,
    );
  });
});
