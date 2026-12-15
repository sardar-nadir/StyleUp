import { afterAll, beforeEach, describe, expect, it } from "vitest";

import * as publicGlow from "@/app/api/v1/glow-id/[identifier]/route";
import * as publicProfile from "@/app/api/v1/professionals/[identifier]/route";
import * as location from "@/app/api/v1/professionals/me/locations/[locationId]/route";
import * as locations from "@/app/api/v1/professionals/me/locations/route";
import * as onboarding from "@/app/api/v1/professionals/me/onboarding/route";
import * as profile from "@/app/api/v1/professionals/me/route";
import * as membership from "@/app/api/v1/professionals/me/worlds/[worldId]/route";
import * as worlds from "@/app/api/v1/professionals/me/worlds/route";
import { seedBeautyWorlds } from "@/infrastructure/db/seeds/beauty-worlds";

import { api, json, markVerified, register } from "./app";
import {
  closePool,
  dbEnabled,
  getPool,
  getTestDb,
  insertBooking,
  insertService,
  insertUser,
  resetData,
} from "./helpers";

const me = "/api/v1/professionals/me";
const studio = { label: "Studio", city: "Leeds", countryCode: "GB" };

async function professional(verified = true) {
  const account = await register("PROFESSIONAL");
  expect(account.status).toBe(200);
  if (verified) await markVerified(account.email);
  const { rows } = await getPool().query<{ id: string; slug: string }>(
    "SELECT p.id, p.slug FROM professional_profiles p JOIN users u ON u.id = p.user_id WHERE u.email = $1",
    [account.email],
  );
  const [profileRow] = rows;
  if (!profileRow)
    throw new Error("Registration did not create a professional profile");
  return { ...account, ...profileRow };
}

const join = (cookie: string, world = "hair") =>
  api(worlds.POST, "POST", me + "/worlds", { cookie, body: { world } });
const leave = (cookie: string, worldId: string) =>
  api(membership.DELETE, "DELETE", me + "/worlds/" + worldId, {
    cookie,
    params: { worldId },
  });
const addLocation = (cookie: string, body: object = studio) =>
  api(locations.POST, "POST", me + "/locations", { cookie, body });
const editLocation = (cookie: string, locationId: string, body: object) =>
  api(location.PATCH, "PATCH", me + "/locations/" + locationId, {
    cookie,
    params: { locationId },
    body,
  });
const deactivate = (cookie: string, locationId: string) =>
  api(location.DELETE, "DELETE", me + "/locations/" + locationId, {
    cookie,
    params: { locationId },
  });
const getPublic = (identifier: string) =>
  api(publicProfile.GET, "GET", "/api/v1/professionals/" + identifier, {
    params: { identifier },
  });
const getOnboarding = async (cookie: string) =>
  (await json(await api(onboarding.GET, "GET", me + "/onboarding", { cookie })))
    .data;
const publish = (cookie: string) =>
  api(profile.PATCH, "PATCH", me, {
    cookie,
    body: { bio: "Barber", isPublic: true },
  });

describe.skipIf(!dbEnabled)("Phase 03B professional routes", () => {
  beforeEach(async () => {
    await resetData();
    await seedBeautyWorlds(getTestDb());
  });
  afterAll(closePool);

  it("requires a professional session and protects writes with verification and CSRF", async () => {
    expect((await api(onboarding.GET, "GET", me + "/onboarding")).status).toBe(
      401,
    );
    const client = await register("CLIENT");
    expect(
      (await api(worlds.GET, "GET", me + "/worlds", { cookie: client.cookie }))
        .status,
    ).toBe(403);
    const { cookie, email } = await professional(false);
    expect(
      (await api(locations.GET, "GET", me + "/locations", { cookie })).status,
    ).toBe(200);
    for (const response of [await join(cookie), await addLocation(cookie)]) {
      expect(response.status).toBe(403);
      expect((await json(response)).error.code).toBe("EMAIL_NOT_VERIFIED");
    }
    await markVerified(email);
    const crossOrigin = await api(locations.POST, "POST", me + "/locations", {
      cookie,
      body: studio,
      origin: "https://example.org",
    });
    expect(crossOrigin.status).toBe(403);
    expect((await addLocation(cookie, { ...studio, latitude: 0 })).status).toBe(
      422,
    );
  });

  it("joins idempotently, uses live capabilities, scopes membership and protects references", async () => {
    const pro = await professional();
    const other = await professional();
    expect((await join(pro.cookie, "missing")).status).toBe(404);
    expect((await join(pro.cookie, "nails")).status).toBe(409);
    await getPool().query(
      "UPDATE beauty_worlds SET content_enabled = true WHERE slug = 'nails'",
    );
    const responses = await Promise.all([
      join(pro.cookie, " NAILS "),
      join(pro.cookie, "nails"),
      join(pro.cookie, "nails"),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 200, 201,
    ]);
    const entries = await Promise.all(
      responses.map((response) => json(response)),
    );
    const entry = entries[0]!.data;
    expect(entries.map(({ data }) => data)).toEqual([entry, entry, entry]);
    expect(entry).toMatchObject({
      slug: "nails",
      capabilities: { booking: false, content: true },
    });
    const mine = await api(worlds.GET, "GET", me + "/worlds", {
      cookie: pro.cookie,
    });
    expect((await json(mine)).data).toEqual([entry]);
    expect((await leave(other.cookie, entry.id)).status).toBe(404);
    await getPool().query(
      "UPDATE beauty_worlds SET content_enabled = false WHERE id = $1",
      [entry.id],
    );
    expect((await leave(pro.cookie, entry.id)).status).toBe(204);
    expect((await leave(pro.cookie, entry.id)).status).toBe(404);
    const hair = (await json(await join(pro.cookie))).data;
    await insertService(pro.id, hair.id);
    expect((await leave(pro.cookie, hair.id)).status).toBe(409);
    const audit = await getPool().query(
      "SELECT action FROM audit_logs WHERE resource_id = $1 ORDER BY action",
      [entry.id],
    );
    expect(audit.rows.map(({ action }) => action)).toEqual([
      "professional_world.joined",
      "professional_world.left",
    ]);
  });

  it("enforces location ownership and keeps exactly one primary during concurrent changes", async () => {
    const { cookie } = await professional();
    const other = await professional();
    const responses = await Promise.all([
      addLocation(cookie),
      addLocation(cookie, { ...studio, label: "Second" }),
    ]);
    expect(responses.map((response) => response.status)).toEqual([201, 201]);
    const mine = async () =>
      (
        await json(
          await api(locations.GET, "GET", me + "/locations", { cookie }),
        )
      ).data;
    const [primary, second] = await mine();
    expect(primary.isPrimary).toBe(true);
    expect(second.isPrimary).toBe(false);
    const locationId = second.id;
    const own = await api(
      location.GET,
      "GET",
      me + "/locations/" + locationId,
      { cookie, params: { locationId } },
    );
    expect((await json(own)).data).toEqual(second);
    const foreign = await api(
      location.GET,
      "GET",
      me + "/locations/" + locationId,
      { cookie: other.cookie, params: { locationId } },
    );
    expect(foreign.status).toBe(404);
    expect(
      (await editLocation(other.cookie, locationId, { label: "Stolen" }))
        .status,
    ).toBe(404);
    expect((await deactivate(other.cookie, locationId)).status).toBe(404);
    expect((await deactivate(cookie, "bad-id")).status).toBe(422);
    const edits = await Promise.all([
      editLocation(cookie, primary.id, { isPrimary: true }),
      editLocation(cookie, locationId, { isPrimary: true }),
    ]);
    expect(edits.map((response) => response.status)).toEqual([200, 200]);
    expect(
      (await mine()).map((row: { isPrimary: boolean }) => row.isPrimary),
    ).toEqual([true, false]);
  });

  it("preserves historical references and promotes an active location on deactivation", async () => {
    const { id: professionalId, cookie } = await professional();
    const { id: worldId } = (await json(await join(cookie))).data;
    const first = (await json(await addLocation(cookie))).data;
    const second = (await json(await addLocation(cookie))).data;
    const serviceId = await insertService(professionalId, worldId);
    const clientId = await insertUser();
    await insertBooking(
      { clientId, professionalId, serviceId, worldId, locationId: first.id },
      "2030-01-01T10:00:00Z",
      { status: "completed" },
    );
    const deletes = await Promise.all([
      deactivate(cookie, first.id),
      deactivate(cookie, first.id),
    ]);
    expect(deletes.map((response) => response.status)).toEqual([200, 200]);
    expect((await json(deletes[0])).data).toMatchObject({
      isActive: false,
      isPrimary: false,
    });
    const own = await api(locations.GET, "GET", me + "/locations", { cookie });
    expect(
      (await json(own)).data.map(
        ({ id, isPrimary }: { id: string; isPrimary: boolean }) => [
          id,
          isPrimary,
        ],
      ),
    ).toEqual([
      [second.id, true],
      [first.id, false],
    ]);
    expect(
      (await editLocation(cookie, first.id, { isPrimary: true })).status,
    ).toBe(409);
    expect(
      (await getPool().query("SELECT location_id FROM bookings")).rows,
    ).toEqual([{ location_id: first.id }]);
    expect(
      (
        await getPool().query(
          "SELECT action FROM audit_logs WHERE resource_id = $1 AND action = 'professional_location.deactivated'",
          [first.id],
        )
      ).rowCount,
    ).toBe(1);
    await deactivate(cookie, second.id);
    const reactivated = await editLocation(cookie, first.id, {
      isActive: true,
    });
    expect((await json(reactivated)).data).toMatchObject({
      isActive: true,
      isPrimary: true,
    });
  });

  it("derives readiness and protects addresses on public profile and GlowID lookups", async () => {
    const { cookie, id, slug } = await professional();
    expect(await getOnboarding(cookie)).toMatchObject({
      canPublish: false,
      booking: { ready: false },
    });
    expect((await getPublic(slug)).status).toBe(404);
    expect((await publish(cookie)).status).toBe(200);
    const published = await getOnboarding(cookie);
    expect(published).toMatchObject({
      canPublish: true,
      booking: { ready: false },
    });
    expect(published.steps).toContainEqual({
      key: "published",
      done: true,
      requiredForPublish: false,
    });

    const { id: worldId } = (await json(await join(cookie))).data;
    const address = {
      addressLine1: "10 Main Street",
      postalCode: "LS1",
      latitude: 53,
      longitude: -1,
    };
    const first = (
      await json(await addLocation(cookie, { ...studio, ...address }))
    ).data;
    const second = (
      await json(
        await addLocation(cookie, {
          ...studio,
          ...address,
          isAddressPublic: true,
        }),
      )
    ).data;
    await insertService(id, worldId);
    await getPool().query(
      "INSERT INTO working_hours (professional_id, location_id, day_of_week, start_time, end_time) VALUES ($1,$2,1,'09:00','17:00')",
      [id, first.id],
    );
    expect((await getOnboarding(cookie)).booking.ready).toBe(true);
    const publicData = (await json(await getPublic(slug))).data;
    expect(publicData.worlds).toEqual([
      { slug: "hair", name: "Hair", bookingEnabled: true },
    ]);
    expect(publicData.booking).toEqual({
      ready: true,
      nextAvailableAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
    expect(publicData.locations[0]).toEqual({
      id: first.id,
      label: "Studio",
      city: "Leeds",
      region: null,
      countryCode: "GB",
      isPrimary: true,
    });
    expect(publicData.locations[1]).toMatchObject({
      id: second.id,
      ...address,
    });
    const glow = await api(publicGlow.GET, "GET", "/api/v1/glow-id/" + slug, {
      params: { identifier: slug },
    });
    expect((await json(glow)).data).toEqual(publicData);
    await deactivate(cookie, first.id);
    expect((await getOnboarding(cookie)).booking.ready).toBe(false);
    const after = (await json(await getPublic(slug))).data;
    expect(after.locations.map(({ id }: { id: string }) => id)).toEqual([
      second.id,
    ]);
    await getPool().query(
      "UPDATE beauty_worlds SET booking_enabled = false, content_enabled = false WHERE id = $1",
      [worldId],
    );
    expect((await json(await getPublic(slug))).data.worlds).toEqual([]);
  });
});
