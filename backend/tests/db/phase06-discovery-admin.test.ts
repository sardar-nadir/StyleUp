import { afterAll, beforeEach, describe, expect, it } from "vitest";

import * as admin from "@/app/api/v1/admin/users/route";
import * as user from "@/app/api/v1/admin/users/[userId]/route";
import * as disable from "@/app/api/v1/admin/users/[userId]/disable/route";
import * as reactivate from "@/app/api/v1/admin/users/[userId]/reactivate/route";
import * as booking from "@/app/api/v1/bookings/route";
import * as discovery from "@/app/api/v1/discovery/professionals/route";
import * as feed from "@/app/api/v1/feed/route";
import * as profile from "@/app/api/v1/professionals/[identifier]/route";
import * as me from "@/app/api/v1/users/me/route";
import { seedBeautyWorlds } from "@/infrastructure/db/seeds/beauty-worlds";

import {
  api,
  auth,
  cookieOf,
  json,
  login,
  markVerified,
  PASSWORD,
  uniqueEmail,
} from "./app";
import {
  closePool,
  dbEnabled,
  getPool,
  getTestDb,
  insertBooking,
  insertLocation,
  insertProfessional,
  insertService,
  resetData,
} from "./helpers";

const searchPath = "/api/v1/discovery/professionals";
const adminPath = "/api/v1/admin/users";
const sql = (query: string, params: unknown[] = []) =>
  getPool().query(query, params);
const search = (params: Record<string, string> = {}) =>
  api(discovery.GET, "GET", searchPath + "?" + new URLSearchParams(params));
const adminList = (cookie?: string, params: Record<string, string> = {}) =>
  api(admin.GET, "GET", adminPath + "?" + new URLSearchParams(params), {
    cookie,
  });
const adminDetail = (userId: string, cookie?: string) =>
  api(user.GET, "GET", adminPath + "/" + userId, {
    cookie,
    params: { userId },
  });
const disableUser = (userId: string, cookie?: string, reason?: string) =>
  api(disable.POST, "POST", adminPath + "/" + userId + "/disable", {
    cookie,
    params: { userId },
    body: reason === undefined ? undefined : { reason },
  });
const reactivateUser = (userId: string, cookie?: string, body?: object) =>
  api(reactivate.POST, "POST", adminPath + "/" + userId + "/reactivate", {
    cookie,
    params: { userId },
    body,
  });

async function account(
  role: "CLIENT" | "PROFESSIONAL" | "ADMIN",
  name = "StyleUp Member",
) {
  const email = uniqueEmail("phase06");
  const registered = await auth("POST", "/sign-up/email", {
    ip: "198.51.100.206",
    body: {
      name,
      email,
      password: PASSWORD,
      accountType: role === "ADMIN" ? "CLIENT" : role,
    },
  });
  expect(registered.status).toBe(200);
  await markVerified(email);
  if (role === "ADMIN")
    await sql("UPDATE users SET role='ADMIN' WHERE email=$1", [email]);
  const {
    rows: [user],
  } = await sql("SELECT id FROM users WHERE email=$1", [email]);
  return { id: user.id as string, email, cookie: cookieOf(registered) };
}

async function world(slug: "hair" | "nails" = "hair") {
  const {
    rows: [row],
  } = await sql("SELECT id FROM beauty_worlds WHERE slug=$1", [slug]);
  return row.id as string;
}

async function studio(
  name: string,
  options: {
    public?: boolean;
    active?: boolean;
    verified?: boolean;
    accountId?: string;
    glowId?: string;
  } = {},
) {
  const worldId = await world();
  const glowId = options.glowId ?? "glow" + crypto.randomUUID().slice(0, 8);
  let professionalId: string;
  let accountId: string;
  if (options.accountId) {
    accountId = options.accountId;
    const {
      rows: [row],
    } = await sql(
      "SELECT id, (SELECT glow_id FROM glow_ids WHERE user_id=$1) AS glow_id FROM professional_profiles WHERE user_id=$1",
      [accountId],
    );
    professionalId = row.id;
    await sql(
      "INSERT INTO professional_worlds(professional_id,world_id) VALUES ($1,$2)",
      [professionalId, worldId],
    );
    return finish(row.glow_id);
  }
  const professional = await insertProfessional([worldId]);
  professionalId = professional.id;
  accountId = professional.userId;
  await sql("INSERT INTO glow_ids(user_id,glow_id) VALUES ($1,$2)", [
    accountId,
    glowId,
  ]);
  return finish(glowId);

  async function finish(identifier: string) {
    await sql(
      "UPDATE professional_profiles SET display_name=$2, business_name='Studio and Spa', is_public=$3, timezone='UTC' WHERE id=$1",
      [professionalId, name, options.public ?? true],
    );
    await sql(
      "UPDATE users SET email_verified=$2, status=CASE WHEN $3 THEN 'active'::user_status ELSE 'disabled'::user_status END, disabled_at=CASE WHEN $3 THEN NULL ELSE now() END WHERE id=$1",
      [accountId, options.verified ?? true, options.active ?? true],
    );
    return {
      id: professionalId,
      userId: accountId,
      glowId: identifier,
      worldId,
    };
  }
}

type Studio = Awaited<ReturnType<typeof studio>>;
async function offer(
  pro: Studio,
  name: string,
  price: number,
  active = true,
  currency = "GBP",
) {
  const id = await insertService(pro.id, pro.worldId);
  await sql(
    "UPDATE services SET name=$2, price_minor=$3, is_active=$4, currency=$5 WHERE id=$1",
    [id, name, price, active, currency],
  );
  return id;
}

async function locate(
  pro: Studio,
  latitude: number,
  longitude: number,
  isPublic = true,
  city = "York",
) {
  const id = await insertLocation(pro.id);
  await sql(
    `UPDATE professional_locations SET city=$2, region='Yorkshire', postal_code='YO1 2AB',
    address_line1='Private street', label='Private street label', latitude=$3, longitude=$4, is_address_public=$5 WHERE id=$1`,
    [id, city, latitude, longitude, isPublic],
  );
  return id;
}

async function schedule(pro: Studio, locationId: string | null = null) {
  await sql(
    `INSERT INTO working_hours(professional_id,location_id,day_of_week,start_time,end_time)
    SELECT $1,$2,day,'08:00','19:00' FROM generate_series(1,7) day`,
    [pro.id, locationId],
  );
}

async function imageAndLook(pro: Studio) {
  const {
    rows: [media],
  } = await sql(
    `INSERT INTO media_assets (owner_id,storage_key,mime_type,size_bytes,status,visibility,purpose,verified_at,upload_expires_at,reserved_bytes)
     VALUES ($1,$2,'image/png',90,'verified','public','portfolio',now(),now(),90) RETURNING id`,
    [pro.userId, `test/${pro.glowId}`],
  );
  await sql("UPDATE professional_profiles SET avatar_media_id=$2 WHERE id=$1", [
    pro.id,
    media.id,
  ]);
  const publicId = "look-" + pro.glowId;
  const {
    rows: [look],
  } = await sql(
    `INSERT INTO looks(public_id,professional_id,world_id,title,status,published_at)
      VALUES ($1,$2,$3,'Published style','published',now()) RETURNING id`,
    [publicId, pro.id, pro.worldId],
  );
  await sql("INSERT INTO look_media(look_id,media_id) VALUES ($1,$2)", [
    look.id,
    media.id,
  ]);
  return { publicId, mediaId: media.id as string };
}

describe.skipIf(!dbEnabled)("Phase 06 discovery and minimal admin", () => {
  beforeEach(async () => {
    await resetData();
    await seedBeautyWorlds(getTestDb());
  });
  afterAll(closePool);

  it("ranks display and business names ahead of services and returns bounded public cards", async () => {
    const named = await studio("Copper & Co");
    const business = await studio("Acme Studio");
    await sql(
      "UPDATE professional_profiles SET business_name='Copper Studio' WHERE id=$1",
      [business.id],
    );
    const stylist = await studio("York Styles");
    const serviceId = await offer(stylist, "Copper Colour", 6500);
    await offer(stylist, "Trim", 3000);
    await offer(stylist, "Copper Highlights", 9000);
    await offer(stylist, "Copper Retired", 2000, false);
    await offer(
      await studio("Copper Disabled", { active: false }),
      "Copper",
      1000,
    );
    await offer(
      await studio("Copper Draft", { public: false }),
      "Copper",
      1000,
    );
    const location = await locate(stylist, 53.96, -1.08);
    await locate(stylist, 53.97, -1.08);
    await locate(stylist, 53.8, -1.55, true, "Leeds");
    await schedule(stylist, location);
    const image = await imageAndLook(stylist);
    const response = await search({ q: "copper" });
    expect(response.status).toBe(200);
    const page = await json(response);
    expect(page.data.map((item: { glowId: string }) => item.glowId)).toEqual([
      named.glowId,
      business.glowId,
      stylist.glowId,
    ]);
    expect(page.data[2]).toMatchObject({
      glowId: stylist.glowId,
      shareUrl: expect.stringContaining(stylist.glowId),
      profileImage: { accessUrl: "/api/v1/media/" + image.mediaId },
      worlds: [{ slug: "hair", bookingEnabled: true }],
      booking: { ready: true, nextAvailableAt: expect.any(String) },
      services: [
        { id: serviceId, priceMinor: 6500, currency: "GBP" },
        { name: "Copper Highlights" },
      ],
      portfolio: { latest: { publicId: image.publicId } },
    });
    expect(page.data[2]).not.toHaveProperty("id");
    expect(
      (await json(await search({ q: "york styles", city: "Leeds" }))).data,
    ).toMatchObject([{ booking: { ready: false, nextAvailableAt: null } }]);
    expect((await json(await search({ q: "Copper%_" }))).data).toEqual([]);
    await sql("UPDATE media_assets SET visibility='private' WHERE id=$1", [
      image.mediaId,
    ]);
    expect((await json(await search({ q: "york styles" }))).data).toMatchObject(
      [{ profileImage: null, portfolio: { latest: null } }],
    );
  });

  it("finds professionals by GlowID, with or without the @, exact handle first", async () => {
    await studio("Ana Ortiz", { glowId: "curlsbyana" });
    await studio("Bea Lind", { glowId: "curlsbyana_two" });
    await studio("Hidden", { public: false, glowId: "curlsbyana_x" });
    for (const q of ["curlsbyana", "@CurlsByAna"]) {
      const page = await json(await search({ q }));
      expect(page.data.map((item: { glowId: string }) => item.glowId)).toEqual([
        "curlsbyana",
        "curlsbyana_two",
      ]);
    }
    // An underscore is literal, not a wildcard.
    expect(
      (await json(await search({ q: "byana_" }))).data.map(
        (item: { glowId: string }) => item.glowId,
      ),
    ).toEqual(["curlsbyana_two"]);
  });

  it("searches and pages through professionals with dotted GlowIDs", async () => {
    await studio("Dotted Studio", { glowId: "a.b" });
    await studio("Another Studio", { glowId: "a.b-two" });
    await studio("Similar Studio", { glowId: "acb" });
    const q = "@A.B";
    const first = await json(await search({ q, limit: "1" }));
    expect(first.data).toMatchObject([{ glowId: "a.b" }]);
    expect(first.meta.nextCursor).toEqual(expect.any(String));
    const next = await json(await search({ q, cursor: first.meta.nextCursor }));
    expect(next.data).toMatchObject([{ glowId: "a.b-two" }]);
    expect(next.data).toHaveLength(1);
  });

  it("combines world, service, location, price and readiness filters without duplicate professionals", async () => {
    const first = await studio("First");
    const second = await studio("Second");
    const third = await studio("Wrong Currency");
    const hair = await offer(first, "Wash & Cut", 3500);
    await offer(first, "Wash & Restyle", 6000);
    const secondOffer = await offer(second, "Wash & Cut", 3500);
    await offer(third, "Wash & Cut", 3500, true, "USD");
    await locate(first, 53.96, -1.08);
    await locate(first, 53.95, -1.08);
    await locate(second, 53.96, -1.08);
    await locate(third, 53.96, -1.08);
    await schedule(first);
    const filters = {
      world: "hair",
      service: "wash",
      city: "YORK",
      region: "yorkshire",
      countryCode: "gb",
      postalCode: "yo1 2ab",
      minPriceMinor: "3000",
      maxPriceMinor: "4000",
      currency: "GBP",
      sort: "price",
    };
    const page = await json(await search({ ...filters, bookingReady: "true" }));
    expect(page.data).toMatchObject([
      { glowId: first.glowId, services: [{ id: hair }] },
    ]);
    expect(
      (await json(await search({ ...filters, bookingReady: "false" }))).data,
    ).toMatchObject([{ glowId: second.glowId }]);
    expect(
      (await json(await search({ ...filters, world: "nails" }))).data,
    ).toEqual([]);
    expect((await json(await search({ serviceId: hair }))).data).toMatchObject([
      { glowId: first.glowId },
    ]);
    const all = await json(await search({ ...filters, limit: "1" }));
    expect(all.data).toHaveLength(1);
    const next = await json(
      await search({ ...filters, limit: "1", cursor: all.meta.nextCursor }),
    );
    expect(next.data).toHaveLength(1);
    expect(new Set([all.data[0].glowId, next.data[0].glowId])).toEqual(
      new Set([first.glowId, second.glowId]),
    );
    expect(next.meta.nextCursor).toBeNull();
    await sql("UPDATE services SET price_minor=3900 WHERE id=$1", [
      secondOffer,
    ]);
    expect(
      (await json(await search({ ...filters, sort: "-price" }))).data,
    ).toMatchObject([{ glowId: second.glowId }, { glowId: first.glowId }]);
    expect((await search({ cursor: "invalid" })).status).toBe(400);
  });

  it("uses only opted-in locations for postal or nearby matches and filters by exact distance", async () => {
    const close = await studio("Near");
    const far = await studio("Far");
    const hidden = await studio("Hidden address");
    const diagonal = await studio("Bounding box corner");
    await locate(close, 0, -179.98);
    await locate(far, 0, 179.92);
    await locate(hidden, 0, 179.99, false);
    await locate(hidden, 0, 177);
    await locate(diagonal, 0.08, -179.93);
    const page = await json(
      await search({
        latitude: "0",
        longitude: "179.99",
        radiusKm: "10",
        limit: "1",
      }),
    );
    expect(page.data).toMatchObject([
      { glowId: close.glowId, distanceKm: 3.336 },
    ]);
    const next = await json(
      await search({
        latitude: "0",
        longitude: "179.99",
        radiusKm: "10",
        limit: "1",
        cursor: page.meta.nextCursor,
      }),
    );
    expect(next.data).toMatchObject([
      { glowId: far.glowId, distanceKm: 7.784 },
    ]);
    expect(next.meta.nextCursor).toBeNull();
    const city = await json(await search({ q: "hidden", city: "York" }));
    const privateLocation = city.data[0].locations.find(
      (location: { label?: string }) => !location.label,
    );
    expect(privateLocation).toMatchObject({ city: "York", distanceKm: null });
    for (const field of [
      "latitude",
      "longitude",
      "postalCode",
      "addressLine1",
      "addressLine2",
      "label",
    ])
      expect(privateLocation).not.toHaveProperty(field);
    const postal = await json(
      await search({ q: "hidden", postalCode: "YO1 2AB" }),
    );
    expect(postal.data[0].locations).toHaveLength(1);
    expect(postal.data[0].locations[0].longitude).toBe(177);
    expect((await search({ latitude: "0" })).status).toBe(422);
  });

  it("restricts admin routes, filters registrations and audits successful reads without credentials", async () => {
    const adminActor = await account("ADMIN");
    const client = await account("CLIENT", "Maya Client");
    const professional = await account("PROFESSIONAL");
    await sql(
      "UPDATE users SET created_at='2025-12-31T09:00:00.000001Z' WHERE id=$1",
      [client.id],
    );
    for (const [cookie, status] of [
      [undefined, 401],
      [client.cookie, 403],
      [professional.cookie, 403],
    ] as const) {
      expect((await adminList(cookie)).status).toBe(status);
      expect((await adminDetail(client.id, cookie)).status).toBe(status);
      expect((await disableUser(client.id, cookie)).status).toBe(status);
    }
    const results = await json(
      await adminList(adminActor.cookie, {
        q: "maya",
        role: "CLIENT",
        status: "active",
        from: "2025-12-31T09:00:00Z",
        to: "2026-01-01T00:00:00Z",
      }),
    );
    expect(results.data).toMatchObject([
      { id: client.id, email: client.email, role: "CLIENT" },
    ]);
    expect(results.meta).toMatchObject({ totalCount: 3, filteredCount: 1 });
    const empty = await json(
      await adminList(adminActor.cookie, { q: "nonexistent" }),
    );
    expect(empty.data).toEqual([]);
    expect(empty.meta).toMatchObject({ totalCount: 3, filteredCount: 0 });
    const detail = await json(await adminDetail(client.id, adminActor.cookie));
    expect(Object.keys(detail.data).sort()).toEqual([
      "createdAt",
      "disabledAt",
      "email",
      "emailVerified",
      "glowId",
      "id",
      "name",
      "role",
      "status",
    ]);
    expect(
      (await adminDetail(crypto.randomUUID(), adminActor.cookie)).status,
    ).toBe(404);
    const page = await json(
      await adminList(adminActor.cookie, { limit: "1", q: "StyleUp" }),
    );
    const next = await json(
      await adminList(adminActor.cookie, {
        limit: "1",
        q: "StyleUp",
        cursor: page.meta.nextCursor,
      }),
    );
    expect(page.data[0].id).not.toBe(next.data[0].id);
    expect(page.meta).toMatchObject({ totalCount: 3, filteredCount: 2 });
    expect(next.meta).toMatchObject({ totalCount: 3, filteredCount: 2 });
    const audits = await sql(
      "SELECT action,resource_id,metadata FROM audit_logs WHERE actor_user_id=$1 AND action LIKE 'admin.%'",
      [adminActor.id],
    );
    expect(audits.rows).toContainEqual({
      action: "admin.user_viewed",
      resource_id: client.id,
      metadata: {},
    });
    expect(audits.rows).toContainEqual({
      action: "admin.users_listed",
      resource_id: null,
      metadata: { returned: 1 },
    });
    expect(JSON.stringify(audits.rows)).not.toContain(client.email);
  });

  it("allows only verified administrators to reactivate disabled public accounts and audits the change once", async () => {
    const actor = await account("ADMIN");
    const unverified = await account("ADMIN");
    const target = await account("CLIENT");
    const professional = await account("PROFESSIONAL");
    await sql("UPDATE users SET email_verified=false WHERE id=$1", [
      unverified.id,
    ]);
    expect((await reactivateUser(target.id)).status).toBe(401);
    expect((await reactivateUser(target.id, target.cookie)).status).toBe(403);
    expect((await reactivateUser(target.id, professional.cookie)).status).toBe(
      403,
    );
    const denied = await reactivateUser(target.id, unverified.cookie);
    expect(denied.status).toBe(403);
    expect((await json(denied)).error.code).toBe("EMAIL_NOT_VERIFIED");
    expect(
      (await reactivateUser(target.id, actor.cookie, { role: "ADMIN" })).status,
    ).toBe(422);
    expect((await reactivateUser(actor.id, actor.cookie)).status).toBe(409);
    expect(
      (await reactivateUser(crypto.randomUUID(), actor.cookie)).status,
    ).toBe(404);
    expect((await disableUser(target.id, actor.cookie)).status).toBe(200);
    expect((await login(target.email)).response.status).toBe(403);

    const outcomes = await Promise.all([
      reactivateUser(target.id, actor.cookie),
      reactivateUser(target.id, actor.cookie),
    ]);
    expect(outcomes.map(({ status }) => status)).toEqual([200, 200]);
    const changes = await Promise.all(outcomes.map(json));
    expect(changes.map(({ data }) => data.changed)).toContain(true);
    expect(changes.map(({ data }) => data.changed)).toContain(false);
    const detail = await json(await adminDetail(target.id, actor.cookie));
    expect(detail.data).toMatchObject({
      status: "active",
      disabledAt: null,
      role: "CLIENT",
    });
    expect(
      (await api(me.GET, "GET", "/api/v1/users/me", { cookie: target.cookie }))
        .status,
    ).toBe(401);
    expect((await login(target.email)).response.status).toBe(200);
    const audits = await sql(
      "SELECT actor_user_id, resource_id FROM audit_logs WHERE action='account.reactivated' AND resource_id=$1",
      [target.id],
    );
    expect(audits.rows).toEqual([
      { actor_user_id: actor.id, resource_id: target.id },
    ]);

    expect((await disableUser(target.id, actor.cookie)).status).toBe(200);
    await sql("UPDATE users SET deleted_at=now() WHERE id=$1", [target.id]);
    expect((await reactivateUser(target.id, actor.cookie)).status).toBe(404);
  });

  it("blocks admin targets, disables once, revokes sessions and preserves booking and media history", async () => {
    const actor = await account("ADMIN");
    const other = await account("ADMIN");
    const target = await account("PROFESSIONAL");
    const client = await account("CLIENT");
    const pro = await studio("Active stylist", { accountId: target.id });
    const serviceId = await offer(pro, "Haircut", 2500);
    const locationId = await locate(pro, 53.96, -1.08);
    await schedule(pro);
    const media = await imageAndLook(pro);
    const second = await login(target.email);
    const startsAt = new Date(Date.now() + 3 * 86_400_000);
    startsAt.setUTCHours(11, 0, 0, 0);
    await insertBooking(
      {
        clientId: client.id,
        professionalId: pro.id,
        worldId: pro.worldId,
        serviceId,
        locationId,
      },
      startsAt.toISOString(),
      { status: "confirmed" },
    );
    const expected = await sql(
      "SELECT id,status FROM bookings WHERE professional_id=$1",
      [pro.id],
    );
    expect(
      (await disableUser(actor.id.toUpperCase(), actor.cookie)).status,
    ).toBe(409);
    expect((await disableUser(other.id, actor.cookie)).status).toBe(409);
    expect((await disableUser(crypto.randomUUID(), actor.cookie)).status).toBe(
      404,
    );
    const race = await Promise.all([
      disableUser(target.id, actor.cookie, "Private report"),
      disableUser(target.id, actor.cookie, "Private report"),
    ]);
    expect(race.map((response) => response.status)).toEqual([200, 200]);
    const outcomes = await Promise.all(race.map((response) => json(response)));
    expect(outcomes.map(({ data }) => data)).toEqual(
      expect.arrayContaining([
        { sessionsRevoked: 2, alreadyDisabled: false },
        { sessionsRevoked: 0, alreadyDisabled: true },
      ]),
    );
    for (const cookie of [target.cookie, second.cookie])
      expect(
        (await api(me.GET, "GET", "/api/v1/users/me", { cookie })).status,
      ).toBe(401);
    expect((await login(target.email)).response.status).toBe(403);
    expect((await json(await search({ q: "stylist" }))).data).toEqual([]);
    expect(
      (
        await api(profile.GET, "GET", "/api/v1/professionals/" + pro.glowId, {
          params: { identifier: pro.glowId },
        })
      ).status,
    ).toBe(404);
    expect(
      (await json(await api(feed.GET, "GET", "/api/v1/feed"))).data,
    ).toEqual([]);
    expect(
      (
        await api(booking.POST, "POST", "/api/v1/bookings", {
          cookie: client.cookie,
          headers: { "idempotency-key": crypto.randomUUID() },
          body: {
            serviceId,
            locationId,
            startsAt: new Date(
              Date.parse(startsAt.toISOString()) + 3_600_000,
            ).toISOString(),
          },
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await sql("SELECT id,status FROM bookings WHERE professional_id=$1", [
          pro.id,
        ])
      ).rows,
    ).toEqual(expected.rows);
    expect(
      (
        await sql("SELECT status FROM media_assets WHERE id=$1", [
          media.mediaId,
        ])
      ).rows,
    ).toEqual([{ status: "verified" }]);
    expect(
      (await sql("SELECT glow_id FROM glow_ids WHERE user_id=$1", [target.id]))
        .rows,
    ).toEqual([{ glow_id: pro.glowId }]);
    const audit = await sql(
      "SELECT actor_user_id,resource_id,metadata FROM audit_logs WHERE action='account.disabled'",
      [],
    );
    expect(audit.rows).toEqual([
      {
        actor_user_id: actor.id,
        resource_id: target.id,
        metadata: {
          targetRole: "PROFESSIONAL",
          sessionsRevoked: 2,
          hasReason: true,
        },
      },
    ]);
  });
});
