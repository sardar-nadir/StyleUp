/**
 * Applies scripts/sql/runtime-role.sql to the throwaway database, connects as a
 * login role that is a member of it, and proves both halves: the application's
 * real flows work with these privileges, and everything dangerous is refused.
 * Never touches Neon: it only runs against TEST_DATABASE_URL.
 */
import { readFileSync } from "node:fs";

import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { seedBeautyWorlds } from "@/infrastructure/db/seeds/beauty-worlds";

import {
  TEST_DATABASE_URL,
  closePool,
  dbEnabled,
  getPool,
  getTestDb,
  insertLocation,
  insertService,
  resetData,
} from "./helpers";

const ROLE = "styleup_app_test";
const PASS = "runtime-role-test-pass";

function roleUrl(): string {
  const url = new URL(TEST_DATABASE_URL!);
  url.username = ROLE;
  url.password = PASS;
  return url.toString();
}

describe.skipIf(!dbEnabled)("least-privilege runtime role", () => {
  let app: Pool;

  beforeAll(async () => {
    const owner = getPool();
    await owner.query(`DROP OWNED BY ${ROLE}`).catch(() => undefined);
    await owner.query(`DROP ROLE IF EXISTS ${ROLE}`);
    await owner.query(readFileSync("scripts/sql/runtime-role.sql", "utf8"));
    await owner.query(
      `CREATE ROLE ${ROLE} LOGIN PASSWORD '${PASS}' IN ROLE styleup_runtime INHERIT`,
    );
    await resetData();
    // From here on the application itself talks to the database as the runtime role.
    for (const name of ["DATABASE_URL", "DATABASE_URL_UNPOOLED"]) {
      process.env[name] = roleUrl();
    }
    app = new Pool({ connectionString: roleUrl(), max: 4 });
  });

  afterAll(async () => {
    await app?.end();
    const owner = getPool();
    await owner.query(`DROP OWNED BY ${ROLE}`).catch(() => undefined);
    await owner.query(`DROP ROLE IF EXISTS ${ROLE}`).catch(() => undefined);
    await closePool();
  });

  it("grants the waitlist exactly: select, insert, delete (no update)", async () => {
    const { rows } = await app.query(
      `SELECT has_table_privilege('world_waitlist','SELECT') s, has_table_privilege('world_waitlist','INSERT') i,
              has_table_privilege('world_waitlist','DELETE') d, has_table_privilege('world_waitlist','UPDATE') u,
              has_table_privilege('world_waitlist','TRUNCATE') t`,
    );
    expect(rows[0]).toEqual({ s: true, i: true, d: true, u: false, t: false });
  });

  it("grants client worlds exactly: select, insert, delete (no update)", async () => {
    const { rows } = await app.query(
      `SELECT has_table_privilege('client_worlds','SELECT') s, has_table_privilege('client_worlds','INSERT') i,
              has_table_privilege('client_worlds','DELETE') d, has_table_privilege('client_worlds','UPDATE') u,
              has_table_privilege('client_worlds','TRUNCATE') t`,
    );
    expect(rows[0]).toEqual({ s: true, i: true, d: true, u: false, t: false });
  });

  it("allows Phase 03B membership and location writes with history-safe grants", async () => {
    await seedBeautyWorlds(getTestDb());
    const { api, json, markVerified, register } = await import("./app");
    const worlds = await import("@/app/api/v1/professionals/me/worlds/route");
    const membership =
      await import("@/app/api/v1/professionals/me/worlds/[worldId]/route");
    const locations =
      await import("@/app/api/v1/professionals/me/locations/route");
    const location =
      await import("@/app/api/v1/professionals/me/locations/[locationId]/route");
    const { cookie, email } = await register("PROFESSIONAL");
    await markVerified(email);
    const worldsPath = "/api/v1/professionals/me/worlds";
    const locationsPath = "/api/v1/professionals/me/locations";
    const joined = await api(worlds.POST, "POST", worldsPath, {
      cookie,
      body: { world: "hair" },
    });
    expect(joined.status).toBe(201);
    const worldId = (await json(joined)).data.id;
    const left = await api(
      membership.DELETE,
      "DELETE",
      worldsPath + "/" + worldId,
      { cookie, params: { worldId } },
    );
    expect(left.status).toBe(204);
    const added = await api(locations.POST, "POST", locationsPath, {
      cookie,
      body: { city: "Leeds", label: "Studio", countryCode: "GB" },
    });
    expect(added.status).toBe(201);
    const locationId = (await json(added)).data.id;
    const deactivated = await api(
      location.DELETE,
      "DELETE",
      locationsPath + "/" + locationId,
      { cookie, params: { locationId } },
    );
    expect(deactivated.status).toBe(200);
    expect((await json(deactivated)).data.isActive).toBe(false);
    await expect(
      app.query("DELETE FROM professional_locations"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      app.query("UPDATE professional_worlds SET world_id = world_id"),
    ).rejects.toThrow(/permission denied/);
  });

  it("runs the Phase 03C and 03D writes as the restricted role", async () => {
    await seedBeautyWorlds(getTestDb());
    const { api, json, markVerified, register } = await import("./app");
    const worlds = await import("@/app/api/v1/professionals/me/worlds/route");
    const catalog =
      await import("@/app/api/v1/professionals/me/services/route");
    const service =
      await import("@/app/api/v1/professionals/me/services/[serviceId]/route");
    const hours =
      await import("@/app/api/v1/professionals/me/working-hours/route");
    const exceptions =
      await import("@/app/api/v1/professionals/me/availability-exceptions/route");
    const exception =
      await import("@/app/api/v1/professionals/me/availability-exceptions/[exceptionId]/route");
    const { cookie, email } = await register("PROFESSIONAL");
    await markVerified(email);
    const me = "/api/v1/professionals/me";
    expect(
      (
        await api(worlds.POST, "POST", me + "/worlds", {
          cookie,
          body: { world: "hair" },
        })
      ).status,
    ).toBe(201);
    const created = await api(catalog.POST, "POST", me + "/services", {
      cookie,
      body: {
        name: "Cut",
        world: "hair",
        priceMinor: 1000,
        currency: "GBP",
        durationMinutes: 20,
      },
    });
    expect(created.status).toBe(201);
    const serviceId = (await json(created)).data.id;
    expect(
      (
        await api(service.DELETE, "DELETE", me + "/services/" + serviceId, {
          cookie,
          params: { serviceId },
        })
      ).status,
    ).toBe(200);
    for (const intervals of [
      [{ dayOfWeek: 2, startTime: "09:00", endTime: "10:00" }],
      [],
    ]) {
      expect(
        (
          await api(hours.PUT, "PUT", me + "/working-hours", {
            cookie,
            body: { intervals },
          })
        ).status,
      ).toBe(200);
    }
    const closed = await api(
      exceptions.POST,
      "POST",
      me + "/availability-exceptions",
      {
        cookie,
        body: { date: "2030-07-01", type: "unavailable" },
      },
    );
    expect(closed.status).toBe(201);
    const exceptionId = (await json(closed)).data.id;
    const path = me + "/availability-exceptions/" + exceptionId;
    expect(
      (
        await api(exception.PATCH, "PATCH", path, {
          cookie,
          params: { exceptionId },
          body: { reason: "Closed" },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await api(exception.DELETE, "DELETE", path, {
          cookie,
          params: { exceptionId },
        })
      ).status,
    ).toBe(204);
  });

  it("allows media accounting and soft deletion through the restricted role", async () => {
    const {
      rows: [row],
    } = await app.query(
      "INSERT INTO media_usage_counters (key, count) VALUES ('media:2030-01:class-a', 2) RETURNING count",
    );
    expect(Number(row.count)).toBe(2);
    await app.query(
      "UPDATE media_usage_counters SET count = count + 1 WHERE key = 'media:2030-01:class-a'",
    );
    const {
      rows: [owner],
    } = await app.query(
      "INSERT INTO users (name, email, role) VALUES ('Media test', 'media-grant@example.com', 'CLIENT') RETURNING id",
    );
    const {
      rows: [asset],
    } = await app.query(
      "INSERT INTO media_assets (owner_id, storage_key, mime_type, size_bytes) VALUES ($1, 'test-media-grant', 'image/png', 100) RETURNING id",
      [owner.id],
    );
    const updated = await app.query(
      "UPDATE media_assets SET status = 'deleted', deleted_at = now() WHERE id = $1 RETURNING status",
      [asset.id],
    );
    expect(updated.rows[0].status).toBe("deleted");
  });

  it("creates, publishes, reads and archives a Look as the restricted role", async () => {
    await seedBeautyWorlds(getTestDb());
    const { api, auth, cookieOf, json, markVerified, PASSWORD, uniqueEmail } =
      await import("./app");
    const worlds = await import("@/app/api/v1/professionals/me/worlds/route");
    const profile = await import("@/app/api/v1/professionals/me/route");
    const collection = await import("@/app/api/v1/looks/route");
    const item = await import("@/app/api/v1/looks/[lookId]/route");
    const email = uniqueEmail("look-grant");
    const registration = await auth("POST", "/sign-up/email", {
      ip: "198.51.100.201",
      body: {
        email,
        password: PASSWORD,
        name: "Look grant owner",
        accountType: "PROFESSIONAL",
      },
    });
    expect(registration.status).toBe(200);
    const cookie = cookieOf(registration);
    await markVerified(email);
    const {
      rows: [image],
    } = await getPool().query(
      `INSERT INTO media_assets (owner_id, storage_key, mime_type, size_bytes, status, visibility, purpose, verified_at, upload_expires_at, reserved_bytes)
       SELECT id, 'media/verified/grant-test.png', 'image/png', 256, 'verified', 'public', 'portfolio', now(), now(), 256 FROM users WHERE email=$1 RETURNING id`,
      [email],
    );
    const me = "/api/v1/professionals/me";
    expect(
      (
        await api(worlds.POST, "POST", me + "/worlds", {
          cookie,
          body: { world: "hair" },
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await api(profile.PATCH, "PATCH", me, {
          cookie,
          body: { bio: "Stylist", isPublic: true },
        })
      ).status,
    ).toBe(200);
    const created = await api(collection.POST, "POST", "/api/v1/looks", {
      cookie,
      body: { title: "Grant test", world: "hair", mediaIds: [image.id] },
    });
    expect(created.status).toBe(201);
    const { id, publicId } = (await json(created)).data;
    const opts = { cookie, params: { lookId: id } };
    expect(
      (
        await api(item.PATCH, "PATCH", "/api/v1/looks/" + id, {
          ...opts,
          body: { status: "published" },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await api(item.GET, "GET", "/api/v1/looks/" + publicId, {
          params: { lookId: publicId },
        })
      ).status,
    ).toBe(200);
    expect(
      (await api(item.DELETE, "DELETE", "/api/v1/looks/" + id, opts)).status,
    ).toBe(200);
  });

  it("creates, lists, and confirms an appointment as the restricted role", async () => {
    const { api, auth, cookieOf, json, markVerified, PASSWORD, uniqueEmail } =
      await import("./app");
    const { POST, GET } = await import("@/app/api/v1/bookings/route");
    const actions =
      await import("@/app/api/v1/bookings/[bookingId]/[action]/route");
    async function actor(accountType: "CLIENT" | "PROFESSIONAL") {
      const email = uniqueEmail("booking-grant");
      const response = await auth("POST", "/sign-up/email", {
        ip: "198.51.100.203",
        body: {
          email,
          password: PASSWORD,
          name: "Booking grant test",
          accountType,
        },
      });
      expect(response.status).toBe(200);
      await markVerified(email);
      return { cookie: cookieOf(response), email };
    }
    const client = await actor("CLIENT");
    const professional = await actor("PROFESSIONAL");
    const owner = getPool();
    const {
      rows: [profile],
    } = await owner.query(
      "UPDATE professional_profiles SET is_public=true, bio='Barber', timezone='UTC' WHERE user_id=(SELECT id FROM users WHERE email=$1) RETURNING id",
      [professional.email],
    );
    const {
      rows: [world],
    } = await owner.query("SELECT id FROM beauty_worlds WHERE slug='hair'");
    await owner.query(
      "INSERT INTO professional_worlds (professional_id,world_id) VALUES ($1,$2)",
      [profile.id, world.id],
    );
    const serviceId = await insertService(profile.id, world.id);
    const locationId = await insertLocation(profile.id);
    const startsAt = new Date();
    startsAt.setUTCDate(startsAt.getUTCDate() + 2);
    startsAt.setUTCHours(10, 0, 0, 0);
    await owner.query(
      "INSERT INTO working_hours (professional_id,day_of_week,start_time,end_time) VALUES ($1,$2,'10:00','17:00')",
      [profile.id, startsAt.getUTCDay() || 7],
    );
    const path = "/api/v1/bookings";
    const response = await api(POST, "POST", path, {
      cookie: client.cookie,
      headers: { "idempotency-key": crypto.randomUUID() },
      body: { startsAt: startsAt.toISOString(), serviceId, locationId },
    });
    expect(response.status).toBe(201);
    const {
      data: { id: bookingId },
    } = await json(response);
    const confirmed = await api(
      actions.POST,
      "POST",
      path + "/" + bookingId + "/confirm",
      {
        cookie: professional.cookie,
        params: { bookingId, action: "confirm" },
      },
    );
    expect(confirmed.status).toBe(200);
    const list = await api(GET, "GET", path + "?view=upcoming", {
      cookie: client.cookie,
    });
    expect((await json(list)).data).toMatchObject([
      { id: bookingId, status: "confirmed" },
    ]);
    const discovery =
      await import("@/app/api/v1/discovery/professionals/route");
    const discovered = await api(
      discovery.GET,
      "GET",
      "/api/v1/discovery/professionals?serviceId=" + serviceId,
    );
    expect(discovered.status).toBe(200);
    expect((await json(discovered)).data).toMatchObject([
      { services: [{ id: serviceId }], booking: { ready: true } },
    ]);
  });

  it("is idempotent: applying the script twice succeeds", async () => {
    await getPool().query(readFileSync("scripts/sql/runtime-role.sql", "utf8"));
  });

  it("is not a superuser, not an owner, and cannot create roles or databases", async () => {
    const { rows } = await app.query(
      `SELECT rolsuper, rolcreaterole, rolcreatedb, rolbypassrls FROM pg_roles WHERE rolname = current_user`,
    );
    expect(rows[0]).toEqual({
      rolsuper: false,
      rolcreaterole: false,
      rolcreatedb: false,
      rolbypassrls: false,
    });
    const owned = await app.query(
      `SELECT count(*)::int n FROM pg_tables WHERE schemaname = 'public' AND tableowner = current_user`,
    );
    expect(owned.rows[0].n).toBe(0);
  });

  describe("refuses everything outside the application's needs", () => {
    it.each([
      ["DROP TABLE users", "must be owner"],
      ["TRUNCATE users CASCADE", "permission denied"],
      ["TRUNCATE audit_logs", "permission denied"],
      ["ALTER TABLE users ADD COLUMN x int", "must be owner"],
      ["CREATE TABLE sneaky (id int)", "permission denied"],
      ["CREATE SCHEMA sneaky", "permission denied"],
      ["DELETE FROM users", "permission denied"],
      ["DELETE FROM glow_ids", "permission denied"],
      ["UPDATE glow_ids SET glow_id = 'x'", "permission denied"],
      ["UPDATE audit_logs SET action = 'x.y'", "permission denied"],
      ["DELETE FROM audit_logs", "permission denied"],
      ["INSERT INTO beauty_worlds DEFAULT VALUES", "permission denied"],
      ["DELETE FROM beauty_worlds", "permission denied"],
      ["DELETE FROM services", "permission denied"],
      ["UPDATE working_hours SET day_of_week = 1", "permission denied"],
      ["DELETE FROM bookings", "permission denied"],
      ["UPDATE bookings SET price_minor = 1", "permission denied"],
      [
        "UPDATE booking_status_history SET reason = 'overwrite'",
        "permission denied",
      ],
      ["DELETE FROM looks", "permission denied"],
      ["UPDATE look_media SET position = 0", "permission denied"],
      ["UPDATE look_services SET world_id = world_id", "permission denied"],
      ["DELETE FROM media_assets", "permission denied"],
      ["DELETE FROM media_usage_counters", "permission denied"],
      ["SELECT * FROM drizzle.__drizzle_migrations", "permission denied"],
      [
        "DROP TRIGGER audit_logs_no_update_delete ON audit_logs",
        "must be owner",
      ],
      ["ALTER TABLE audit_logs DISABLE TRIGGER USER", "must be owner"],
      ["CREATE ROLE evil", "permission denied"],
      ["CREATE EXTENSION IF NOT EXISTS dblink", "permission denied"],
      ["COPY users TO PROGRAM 'id'", "permission denied"],
    ])("%s", async (sql, expected) => {
      await expect(app.query(sql)).rejects.toThrow(new RegExp(expected));
    });
  });

  describe("still runs every Phase 02 flow", () => {
    const flows = async () => {
      const harness = await import("./app");
      const me = await import("@/app/api/v1/users/me/route");
      const pro = await import("@/app/api/v1/professionals/me/route");
      const publicPro =
        await import("@/app/api/v1/professionals/[identifier]/route");
      const client = await import("@/app/api/v1/clients/me/route");
      return { ...harness, me, pro, publicPro, client };
    };
    const tokenOf = (link: string) => new URL(link).searchParams.get("token")!;

    it("registers, verifies by email, edits and publishes a profile, then serves it publicly", async () => {
      const h = await flows();
      h.mailbox.clear();
      const reg = await h.register("PROFESSIONAL");
      expect(reg.status).toBe(200);

      const link = h.mailbox.lastLink(reg.email)!;
      const verify = await h.auth(
        "GET",
        new URL(link).pathname.replace("/api/auth", "") + new URL(link).search,
        { origin: null },
      );
      expect(verify.status).toBe(302);

      const login = await h.login(reg.email);
      expect(login.response.status).toBe(200);
      const patch = await h.api(
        h.pro.PATCH,
        "PATCH",
        "/api/v1/professionals/me",
        {
          cookie: login.cookie,
          body: { bio: "Barber in Leeds", isPublic: true },
        },
      );
      expect(patch.status).toBe(200);
      const mine = await h.json(
        await h.api(h.me.GET, "GET", "/api/v1/users/me", {
          cookie: login.cookie,
          origin: null,
        }),
      );
      const publicView = await h.api(
        h.publicPro.GET,
        "GET",
        `/api/v1/professionals/${mine.data.glowId}`,
        {
          origin: null,
          params: { identifier: mine.data.glowId },
        },
      );
      expect(publicView.status).toBe(200);
    });

    it("changes and resets passwords, revokes sessions, and rate limits (DB-backed)", async () => {
      const h = await flows();
      h.mailbox.clear();
      const reg = await h.register("CLIENT");
      const change = await h.auth("POST", "/change-password", {
        cookie: reg.cookie,
        body: {
          currentPassword: h.PASSWORD,
          newPassword: "tangerine-delta-meadow-52",
        },
      });
      expect(change.status).toBe(200);

      await h.auth("POST", "/request-password-reset", {
        body: { email: reg.email },
      });
      const reset = await h.auth("POST", "/reset-password", {
        body: {
          token: tokenOf(h.mailbox.lastLink(reg.email)!),
          newPassword: "walnut-harbor-violet-73",
        },
      });
      expect(reset.status).toBe(200);
      expect(
        (await h.login(reg.email, "walnut-harbor-violet-73")).response.status,
      ).toBe(200);

      // The shared limiter writes rate_limits as the runtime role.
      let last = 0;
      for (let i = 0; i < 12; i += 1) {
        last = (
          await h.auth("POST", "/sign-in/email", {
            body: { email: reg.email, password: "wrong-password-value-1" },
            ip: "198.51.100.77",
          })
        ).status;
      }
      expect(last).toBe(429);
      const limited = await getPool().query(
        `SELECT count(*)::int n FROM rate_limits`,
      );
      expect(limited.rows[0].n).toBeGreaterThan(0);
    });

    it("lists, reads and disables an account through Admin routes as the restricted role", async () => {
      const h = await flows();
      const reg = await h.register("CLIENT");
      const email = h.uniqueEmail("admin-grant");
      const registration = await h.auth("POST", "/sign-up/email", {
        ip: "198.51.100.204",
        body: {
          email,
          password: h.PASSWORD,
          name: "Admin grant test",
          accountType: "CLIENT",
        },
      });
      expect(registration.status).toBe(200);
      const cookie = h.cookieOf(registration);
      await h.markVerified(email);
      await getPool().query(
        "UPDATE users SET role = 'ADMIN' WHERE email = $1",
        [email],
      );
      const target = (
        await getPool().query(`SELECT id FROM users WHERE email = $1`, [
          reg.email,
        ])
      ).rows[0].id;
      const list = await import("@/app/api/v1/admin/users/route");
      const item = await import("@/app/api/v1/admin/users/[userId]/route");
      const disable =
        await import("@/app/api/v1/admin/users/[userId]/disable/route");
      const path = "/api/v1/admin/users";
      const page = await h.api(
        list.GET,
        "GET",
        path + "?q=" + encodeURIComponent(reg.email),
        { cookie },
      );
      expect((await h.json(page)).data).toMatchObject([{ id: target }]);
      const opts = { cookie, params: { userId: target } };
      expect(
        (await h.api(item.GET, "GET", path + "/" + target, opts)).status,
      ).toBe(200);
      const response = await h.api(
        disable.POST,
        "POST",
        path + "/" + target + "/disable",
        opts,
      );
      expect(response.status).toBe(200);
      expect((await h.json(response)).data).toEqual({
        alreadyDisabled: false,
        sessionsRevoked: 1,
      });
      expect(
        (
          await h.api(h.me.GET, "GET", "/api/v1/users/me", {
            cookie: reg.cookie,
            origin: null,
          })
        ).status,
      ).toBe(401);
    });

    it("keeps the append-only audit trail writable but not rewritable", async () => {
      const { rows } = await getPool().query(
        `SELECT count(*)::int n FROM audit_logs`,
      );
      expect(rows[0].n).toBeGreaterThan(0);
      await expect(
        app.query(`UPDATE audit_logs SET action = 'x.y'`),
      ).rejects.toThrow(/permission denied/);
    });
  });
});
