import { afterAll, beforeEach, describe, expect, it } from "vitest";

import * as publicProfile from "@/app/api/v1/professionals/[identifier]/route";
import * as publicService from "@/app/api/v1/professionals/[identifier]/services/[serviceId]/route";
import * as publicServices from "@/app/api/v1/professionals/[identifier]/services/route";
import * as exception from "@/app/api/v1/professionals/me/availability-exceptions/[exceptionId]/route";
import * as exceptions from "@/app/api/v1/professionals/me/availability-exceptions/route";
import * as onboarding from "@/app/api/v1/professionals/me/onboarding/route";
import * as profile from "@/app/api/v1/professionals/me/route";
import * as service from "@/app/api/v1/professionals/me/services/[serviceId]/route";
import * as services from "@/app/api/v1/professionals/me/services/route";
import * as hours from "@/app/api/v1/professionals/me/working-hours/route";
import * as worlds from "@/app/api/v1/professionals/me/worlds/route";
import { seedBeautyWorlds } from "@/infrastructure/db/seeds/beauty-worlds";
import { resolveAvailabilityOverride } from "@/modules/availability/availability-time";

import { api, json, markVerified, register } from "./app";
import {
  closePool,
  dbEnabled,
  getPool,
  getTestDb,
  insertBooking,
  insertLocation,
  insertUser,
  resetData,
} from "./helpers";

const me = "/api/v1/professionals/me";
const catalog = me + "/services";
const schedule = me + "/working-hours";
const rules = me + "/availability-exceptions";
const cut = {
  name: "Haircut",
  description: "Wash and trim",
  world: "hair",
  priceMinor: 2500,
  currency: "GBP",
  durationMinutes: 30,
};
const monday = { dayOfWeek: 1, startTime: "09:00", endTime: "10:00" };

async function professional(verified = true) {
  const account = await register("PROFESSIONAL");
  expect(account.status).toBe(200);
  if (verified) await markVerified(account.email);
  const {
    rows: [row],
  } = await getPool().query<{ id: string; slug: string }>(
    "SELECT p.id, p.slug FROM professional_profiles p JOIN users u ON u.id = p.user_id WHERE u.email = $1",
    [account.email],
  );
  if (!row) throw new Error("Professional profile missing");
  return { ...account, ...row };
}

async function join(cookie: string, world = "hair") {
  const res = await api(worlds.POST, "POST", me + "/worlds", {
    cookie,
    body: { world },
  });
  expect(res.status).toBe(201);
  return (await json(res)).data.id as string;
}

const addService = (cookie: string, body: object = cut) =>
  api(services.POST, "POST", catalog, { cookie, body });
const changeService = (cookie: string, serviceId: string, body: object) =>
  api(service.PATCH, "PATCH", catalog + "/" + serviceId, {
    cookie,
    body,
    params: { serviceId },
  });
const deactivate = (cookie: string, serviceId: string) =>
  api(service.DELETE, "DELETE", catalog + "/" + serviceId, {
    cookie,
    params: { serviceId },
  });
const publicList = (identifier: string, query = "") =>
  api(
    publicServices.GET,
    "GET",
    "/api/v1/professionals/" + identifier + "/services" + query,
    { params: { identifier } },
  );
const publicItem = (identifier: string, serviceId: string) =>
  api(
    publicService.GET,
    "GET",
    "/api/v1/professionals/" + identifier + "/services/" + serviceId,
    { params: { identifier, serviceId } },
  );
const replace = (cookie: string, intervals: object[]) =>
  api(hours.PUT, "PUT", schedule, { cookie, body: { intervals } });
const addException = (cookie: string, body: object) =>
  api(exceptions.POST, "POST", rules, { cookie, body });
const patchException = (cookie: string, exceptionId: string, body: object) =>
  api(exception.PATCH, "PATCH", rules + "/" + exceptionId, {
    cookie,
    body,
    params: { exceptionId },
  });
const deleteException = (cookie: string, exceptionId: string) =>
  api(exception.DELETE, "DELETE", rules + "/" + exceptionId, {
    cookie,
    params: { exceptionId },
  });

describe.skipIf(!dbEnabled)("Phase 03 catalog and scheduling", () => {
  beforeEach(async () => {
    await resetData();
    await seedBeautyWorlds(getTestDb());
  });
  afterAll(closePool);

  it("applies role, verified email, membership and live booking capabilities", async () => {
    const unverified = await professional(false);
    const client = await register("CLIENT");
    expect((await addService(unverified.cookie)).status).toBe(403);
    expect((await replace(unverified.cookie, [monday])).status).toBe(403);
    expect(
      (
        await addException(unverified.cookie, {
          date: "2030-01-01",
          type: "unavailable",
        })
      ).status,
    ).toBe(403);
    expect(
      (await api(services.GET, "GET", catalog, { cookie: client.cookie }))
        .status,
    ).toBe(403);
    expect(
      (await api(hours.GET, "GET", schedule, { cookie: client.cookie })).status,
    ).toBe(403);
    const { cookie } = await professional();
    expect((await addService(cookie)).status).toBe(409);
    await join(cookie);
    expect((await addService(cookie, { ...cut, currency: "ZZZ" })).status).toBe(
      422,
    );
    await getPool().query(
      "UPDATE beauty_worlds SET content_enabled = true WHERE slug = 'nails'",
    );
    await join(cookie, "nails");
    expect((await addService(cookie, { ...cut, world: "nails" })).status).toBe(
      409,
    );
    await getPool().query(
      "UPDATE beauty_worlds SET booking_enabled = true WHERE slug = 'nails'",
    );
    expect((await addService(cookie, { ...cut, world: "nails" })).status).toBe(
      201,
    );
  });

  it("keeps booking snapshots and Look links through pricing edits and soft deactivation", async () => {
    const pro = await professional();
    const other = await professional();
    const worldId = await join(pro.cookie);
    const created = await addService(pro.cookie);
    expect(created.status).toBe(201);
    const { id: serviceId } = (await json(created)).data;
    const locationId = await insertLocation(pro.id);
    const clientId = await insertUser();
    await insertBooking(
      { clientId, professionalId: pro.id, serviceId, worldId, locationId },
      "2030-01-03T09:00:00Z",
    );
    await getPool().query(
      "WITH added AS (INSERT INTO looks (public_id, professional_id, world_id, title) VALUES ('hair-look', $1, $3, 'Hair Look') RETURNING id) INSERT INTO look_services (look_id, service_id, professional_id, world_id) SELECT id, $2, $1, $3 FROM added",
      [pro.id, serviceId, worldId],
    );
    expect(
      (await changeService(other.cookie, serviceId, { priceMinor: 1 })).status,
    ).toBe(404);
    expect((await deactivate(other.cookie, serviceId)).status).toBe(404);
    expect(
      (await changeService(pro.cookie, serviceId, { world: "nails" })).status,
    ).toBe(422);
    const edited = await changeService(pro.cookie, serviceId, {
      priceMinor: 3200,
      currency: "USD",
      durationMinutes: 40,
    });
    expect(edited.status).toBe(200);
    const own = await api(service.GET, "GET", catalog + "/" + serviceId, {
      cookie: pro.cookie,
      params: { serviceId },
    });
    expect((await json(own)).data).toMatchObject({
      priceMinor: 3200,
      currency: "USD",
      durationMinutes: 40,
    });
    for (const response of [
      await deactivate(pro.cookie, serviceId),
      await deactivate(pro.cookie, serviceId),
    ]) {
      expect((await json(response)).data.isActive).toBe(false);
    }
    const all = await api(services.GET, "GET", catalog, { cookie: pro.cookie });
    expect((await json(all)).data).toMatchObject([
      { id: serviceId, isActive: false },
    ]);
    expect(
      (
        await getPool().query(
          "SELECT price_minor, currency, service_duration_minutes FROM bookings",
        )
      ).rows,
    ).toEqual([
      { price_minor: 2500, currency: "GBP", service_duration_minutes: 30 },
    ]);
    expect(
      (await getPool().query("SELECT service_id FROM look_services")).rows,
    ).toEqual([{ service_id: serviceId }]);
    const audit = await getPool().query(
      "SELECT action, metadata FROM audit_logs WHERE resource_id = $1",
      [serviceId],
    );
    expect(
      audit.rows.filter(
        ({ action }) => action === "professional_service.deactivated",
      ),
    ).toHaveLength(1);
    expect(
      audit.rows.find(({ action }) => action === "professional_service.updated")
        ?.metadata,
    ).toMatchObject({
      previousPriceMinor: 2500,
      priceMinor: 3200,
      previousCurrency: "GBP",
      currency: "USD",
    });
    expect(
      (await changeService(pro.cookie, serviceId, { isActive: true })).status,
    ).toBe(200);
  });

  it("paginates public services and hides closed Worlds, inactive services and hidden profiles", async () => {
    const { cookie, slug, email } = await professional();
    await join(cookie);
    const first = (await json(await addService(cookie))).data;
    await addService(cookie, { ...cut, name: "Style" });
    expect((await publicList(slug)).status).toBe(404);
    await api(profile.PATCH, "PATCH", me, {
      cookie,
      body: { bio: "Barber", isPublic: true },
    });
    const page = await json(await publicList(slug, "?limit=1"));
    expect(page.data).toHaveLength(1);
    expect(page.data[0].professional).toMatchObject({
      slug,
      displayName: "Test Person",
    });
    expect(page.data[0]).not.toHaveProperty("isActive");
    expect(page.data[0]).not.toHaveProperty("nextAvailable");
    const next = await json(
      await publicList(slug, "?limit=1&cursor=" + page.meta.nextCursor),
    );
    expect(next.data).toHaveLength(1);
    expect(next.data[0].id).not.toBe(page.data[0].id);
    expect((await publicItem(slug, first.id)).status).toBe(200);
    expect((await publicList(slug, "?limit=51")).status).toBe(422);
    await deactivate(cookie, first.id);
    expect((await publicItem(slug, first.id)).status).toBe(404);
    const publicView = await api(
      publicProfile.GET,
      "GET",
      "/api/v1/professionals/" + slug,
      { params: { identifier: slug } },
    );
    expect((await json(publicView)).data.services).toHaveLength(1);
    await getPool().query(
      "UPDATE beauty_worlds SET booking_enabled = false WHERE slug = 'hair'",
    );
    expect((await json(await publicList(slug))).data).toEqual([]);
    expect(
      (await changeService(cookie, first.id, { isActive: true })).status,
    ).toBe(409);
    await getPool().query(
      "UPDATE users SET status = 'disabled', disabled_at = now() WHERE email = $1",
      [email],
    );
    expect((await publicList(slug)).status).toBe(404);
  });

  it("accepts adjacent hours, rejects overlaps with rollback and serializes full replacements", async () => {
    const pro = await professional();
    const other = await professional();
    const studio = await insertLocation(pro.id);
    const foreign = await insertLocation(other.id);
    const initial = [
      monday,
      { ...monday, startTime: "10:00", endTime: "11:00" },
    ];
    expect((await replace(pro.cookie, initial)).status).toBe(200);
    expect(
      (await replace(pro.cookie, [monday, { ...monday, startTime: "09:30" }]))
        .status,
    ).toBe(409);
    const read = await api(hours.GET, "GET", schedule, { cookie: pro.cookie });
    expect(
      (await json(read)).data.intervals.map(
        ({ startTime }: { startTime: string }) => startTime,
      ),
    ).toEqual(["09:00:00", "10:00:00"]);
    expect(
      (await replace(pro.cookie, [monday, { ...monday, locationId: studio }]))
        .status,
    ).toBe(409);
    expect(
      (await replace(pro.cookie, [{ ...monday, locationId: foreign }])).status,
    ).toBe(404);
    expect(
      (await replace(pro.cookie, [{ ...monday, endTime: "09:00" }])).status,
    ).toBe(422);
    const simultaneous = await Promise.all([
      replace(pro.cookie, [{ ...monday, dayOfWeek: 2, locationId: studio }]),
      replace(pro.cookie, [{ ...monday, dayOfWeek: 7 }]),
    ]);
    expect(simultaneous.map(({ status }) => status)).toEqual([200, 200]);
    const final = await json(
      await api(hours.GET, "GET", schedule, { cookie: pro.cookie }),
    );
    expect(final.data.intervals).toHaveLength(1);
    expect([2, 7]).toContain(final.data.intervals[0].dayOfWeek);
  });

  it("derives readiness for the selected World, service and applicable location", async () => {
    const { cookie, id } = await professional();
    const worldId = await join(cookie);
    const { id: serviceId } = (await json(await addService(cookie))).data;
    const first = await insertLocation(id);
    const second = await insertLocation(id);
    const read = async (query = "") =>
      (
        await json(
          await api(onboarding.GET, "GET", me + "/onboarding" + query, {
            cookie,
          }),
        )
      ).data;
    await api(profile.PATCH, "PATCH", me, {
      cookie,
      body: { bio: "Barber", isPublic: true },
    });
    expect((await read()).booking.ready).toBe(false);
    await replace(cookie, [{ ...monday, locationId: first }]);
    const matching =
      "?worldId=" + worldId + "&serviceId=" + serviceId + "&locationId=";
    expect((await read(matching + first)).booking.ready).toBe(true);
    expect((await read(matching + second)).booking.ready).toBe(false);
    expect(
      (
        await read(
          "?worldId=" + crypto.randomUUID() + "&serviceId=" + serviceId,
        )
      ).booking.ready,
    ).toBe(false);
    await deactivate(cookie, serviceId);
    expect((await read()).booking.ready).toBe(false);
    await changeService(cookie, serviceId, { isActive: true });
    expect((await read()).booking.ready).toBe(true);
    await replace(cookie, []);
    expect((await read()).booking.ready).toBe(false);
  });

  it("manages dated exceptions, rejects contradictions, honors scope and preserves appointments", async () => {
    const pro = await professional();
    const other = await professional();
    const locationId = await insertLocation(pro.id);
    const foreign = await insertLocation(other.id);
    const worldId = await join(pro.cookie);
    const serviceId = (await json(await addService(pro.cookie))).data.id;
    await insertBooking(
      {
        clientId: await insertUser(),
        professionalId: pro.id,
        serviceId,
        worldId,
        locationId,
      },
      "2030-07-01T09:00:00Z",
    );
    await api(profile.PATCH, "PATCH", me, {
      cookie: pro.cookie,
      body: { timezone: "Europe/London" },
    });
    const date = "2030-07-01";
    const closure = {
      date,
      type: "unavailable",
      reason: "Private holiday note",
    };
    const timed = {
      date,
      type: "available",
      startAt: "2030-07-01T08:00:00Z",
      endAt: "2030-07-01T10:00:00Z",
    };
    expect(
      (await addException(pro.cookie, { ...closure, locationId: foreign }))
        .status,
    ).toBe(404);
    expect(
      (await addException(pro.cookie, { date, type: "available" })).status,
    ).toBe(422);
    expect(
      (await addException(pro.cookie, { ...timed, date: "2030-07-02" })).status,
    ).toBe(422);
    const created = await addException(pro.cookie, closure);
    expect(created.status).toBe(201);
    const closedId = (await json(created)).data.id;
    expect((await addException(pro.cookie, timed)).status).toBe(409);
    const local = await addException(pro.cookie, { ...timed, locationId });
    expect(local.status).toBe(201);
    const localRule = (await json(local)).data;
    expect(localRule).toMatchObject({
      startTime: "09:00:00",
      endTime: "11:00:00",
      timezone: "Europe/London",
    });
    expect(
      (await patchException(other.cookie, closedId, { reason: "edit" })).status,
    ).toBe(404);
    expect((await deleteException(other.cookie, closedId)).status).toBe(404);
    expect(
      (await patchException(pro.cookie, localRule.id, { date: "2030-07-02" }))
        .status,
    ).toBe(422);
    expect(
      (
        await patchException(pro.cookie, closedId, {
          reason: "Updated private note",
        })
      ).status,
    ).toBe(200);
    await addException(pro.cookie, { date: "2030-07-03", type: "unavailable" });
    const filter =
      "?from=" +
      date +
      "&to=" +
      date +
      "&locationId=" +
      locationId +
      "&limit=1";
    const read = async (query: string) =>
      json(
        await api(exceptions.GET, "GET", rules + query, { cookie: pro.cookie }),
      );
    const first = await read(filter);
    const second = await read(filter + "&cursor=" + first.meta.nextCursor);
    expect([first.data[0].id, second.data[0].id].sort()).toEqual(
      [closedId, localRule.id].sort(),
    );
    expect(second.meta.nextCursor).toBeNull();
    expect(
      resolveAvailabilityOverride(
        [first.data[0], second.data[0]],
        date,
        locationId,
        "10:00:00",
      ),
    ).toBe("unavailable");
    expect((await deleteException(pro.cookie, closedId)).status).toBe(204);
    expect((await deleteException(pro.cookie, closedId)).status).toBe(404);
    await replace(pro.cookie, []);
    expect((await getPool().query("SELECT status FROM bookings")).rows).toEqual(
      [{ status: "pending" }],
    );
    const audit = await getPool().query(
      "SELECT metadata FROM audit_logs WHERE resource_id = $1",
      [closedId],
    );
    for (const { metadata } of audit.rows) {
      expect(metadata).not.toHaveProperty("reason");
    }
  });

  it("serializes concurrent opposing exceptions for the same scope", async () => {
    const { cookie } = await professional();
    const date = "2030-07-01";
    const responses = await Promise.all([
      addException(cookie, { date, type: "unavailable" }),
      addException(cookie, {
        date,
        type: "available",
        startAt: date + "T09:00:00Z",
        endAt: date + "T10:00:00Z",
      }),
    ]);
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
  });
});
