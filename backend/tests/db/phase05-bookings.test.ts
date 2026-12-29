import { readFileSync } from "node:fs";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

import * as availability from "@/app/api/v1/professionals/[identifier]/services/[serviceId]/availability/route";
import * as entry from "@/app/api/v1/professionals/[identifier]/services/[serviceId]/booking/route";
import * as embedded from "@/app/api/v1/looks/[lookId]/booking/[serviceId]/route";
import * as profile from "@/app/api/v1/professionals/[identifier]/route";
import * as portfolio from "@/app/api/v1/professionals/[identifier]/portfolio/route";
import * as feed from "@/app/api/v1/feed/route";
import * as bookings from "@/app/api/v1/bookings/route";
import * as booking from "@/app/api/v1/bookings/[bookingId]/route";
import * as transition from "@/app/api/v1/bookings/[bookingId]/[action]/route";
import * as reference from "@/app/api/v1/bookings/[bookingId]/references/[mediaId]/route";
import * as history from "@/app/api/v1/clients/me/history/route";
import * as clientProfile from "@/app/api/v1/clients/me/route";
import * as glow from "@/app/api/v1/glow-id/[identifier]/route";
import * as mediaRoute from "@/app/api/v1/media/[mediaId]/route";
import * as env from "@/config/env/server";
import { mediaEnvSchema } from "@/config/env/schemas";
import * as database from "@/infrastructure/db/client";
import * as schema from "@/infrastructure/db/schema";
import { seedBeautyWorlds } from "@/infrastructure/db/seeds/beauty-worlds";
import { expirePendingBookings } from "@/modules/bookings/bookings.service";
import { createMediaService } from "@/modules/media/media.service";
import { pruneStaleRateLimits } from "@/server/http/db-rate-limit";

import { api, json, markVerified, register } from "./app";
import {
  closePool,
  dbEnabled,
  getPool,
  getTestDb,
  insertLocation,
  insertService,
  resetData,
  TEST_DATABASE_URL,
} from "./helpers";
import { TestStorage } from "./media-storage";

const path = "/api/v1/bookings";
const origin = "http://localhost:3000";

async function account(role: "CLIENT" | "PROFESSIONAL", verified = true) {
  const registration = await register(role);
  expect(registration.status).toBe(200);
  if (verified) await markVerified(registration.email);
  const {
    rows: [row],
  } = await getPool().query<{ id: string; glowId: string }>(
    'SELECT u.id,g.glow_id AS "glowId" FROM users u JOIN glow_ids g ON g.user_id=u.id WHERE email=$1',
    [registration.email],
  );
  if (!row) throw new Error("Account missing");
  return { ...row, ...registration, role, emailVerified: verified };
}

async function setup() {
  const pro = await account("PROFESSIONAL");
  const client = await account("CLIENT");
  const {
    rows: [professional],
  } = await getPool().query<{ id: string; slug: string }>(
    "UPDATE professional_profiles SET is_public=true, bio='Barber', timezone='UTC' WHERE user_id=$1 RETURNING id,slug",
    [pro.id],
  );
  const {
    rows: [world],
  } = await getPool().query<{ id: string }>(
    "SELECT id FROM beauty_worlds WHERE slug='hair'",
  );
  const professionalId = professional!.id,
    identifier = professional!.slug,
    worldId = world!.id;
  await getPool().query(
    "INSERT INTO professional_worlds (professional_id,world_id) VALUES ($1,$2)",
    [professionalId, worldId],
  );
  const serviceId = await insertService(professionalId, worldId);
  const locationId = await insertLocation(professionalId);
  const secondLocation = await insertLocation(professionalId);
  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 2);
  tomorrow.setUTCHours(10, 0, 0, 0);
  const startsAt = tomorrow.toISOString();
  await getPool().query(
    "INSERT INTO working_hours (professional_id,day_of_week,start_time,end_time) SELECT $1,day,'10:00','17:00' FROM generate_series(1,7) day",
    [professionalId],
  );
  return {
    pro,
    client,
    professionalId,
    identifier,
    worldId,
    serviceId,
    locationId,
    secondLocation,
    startsAt,
  };
}
type Fixture = Awaited<ReturnType<typeof setup>>;

function create(
  f: Fixture,
  body: object = {},
  key = crypto.randomUUID(),
  cookie = f.client.cookie,
) {
  return api(bookings.POST, "POST", path, {
    cookie,
    headers: { "idempotency-key": key },
    body: {
      serviceId: f.serviceId,
      locationId: f.locationId,
      startsAt: f.startsAt,
      ...body,
    },
  });
}
function action(
  cookie: string,
  bookingId: string,
  value: string,
  body?: object,
) {
  return api(transition.POST, "POST", path + "/" + bookingId + "/" + value, {
    cookie,
    params: { bookingId, action: value },
    body,
  });
}
function read(cookie: string, bookingId: string) {
  return api(booking.GET, "GET", path + "/" + bookingId, {
    cookie,
    params: { bookingId },
  });
}
const later = (instant: string, minutes: number) =>
  new Date(Date.parse(instant) + minutes * 60_000).toISOString();

function slotList(f: Fixture, locationId?: string) {
  return api(
    availability.GET,
    "GET",
    "/api/v1/professionals/" +
      f.identifier +
      "/services/" +
      f.serviceId +
      "/availability?from=" +
      f.startsAt +
      "&to=" +
      later(f.startsAt, 60) +
      (locationId ? "&locationId=" + locationId : ""),
    { params: { identifier: f.identifier, serviceId: f.serviceId } },
  );
}

describe.skipIf(!dbEnabled)(
  "Phase 05 reservation and appointment flows",
  () => {
    beforeEach(async () => {
      await resetData();
      await seedBeautyWorlds(getTestDb());
    });
    afterAll(closePool);

    it("publishes current slots and prevents conflicting concurrent cross-location reservations", async () => {
      const f = await setup();
      const start = (await json(await slotList(f))).data;
      expect(
        start.filter(
          (item: { startsAt: string }) => item.startsAt === f.startsAt,
        ),
      ).toHaveLength(2);
      const other = await account("CLIENT");
      const race = await Promise.all([
        create(f),
        create(
          f,
          { locationId: f.secondLocation },
          crypto.randomUUID(),
          other.cookie,
        ),
      ]);
      expect(race.map((r) => r.status).sort()).toEqual([201, 409]);
      const {
        rows: [count],
      } = await getPool().query("SELECT count(*)::int AS n FROM bookings");
      expect(count.n).toBe(1);
      const subsequent = (await json(await slotList(f, f.secondLocation))).data;
      expect(subsequent[0].startsAt).toBe(later(f.startsAt, 30));
      expect(
        (
          await create(f, {
            locationId: f.secondLocation,
            startsAt: later(f.startsAt, 30),
          })
        ).status,
      ).toBe(201);
    });

    it("keeps keys idempotent and snapshots price, duration, service and location server-side", async () => {
      const f = await setup();
      const key = crypto.randomUUID();
      const pair = await Promise.all([create(f, {}, key), create(f, {}, key)]);
      expect(pair.map((response) => response.status).sort()).toEqual([
        200, 201,
      ]);
      const [first, second] = await Promise.all([
        json(pair[0]!),
        json(pair[1]!),
      ]);
      expect(first.data.id).toBe(second.data.id);
      expect(first.data.service).toMatchObject({
        name: "Haircut",
        priceMinor: 2500,
        durationMinutes: 30,
        currency: "GBP",
      });
      expect(first.data.location.label).toBe("Studio");
      expect(first.data.professional).toEqual({
        glowId: f.pro.glowId,
        slug: f.identifier,
        displayName: expect.any(String),
      });
      expect(first.data.endsAt).toBe(later(f.startsAt, 30));
      expect(
        (await create(f, { locationId: f.secondLocation }, key)).status,
      ).toBe(409);
      expect((await create(f, { priceMinor: 1 })).status).toBe(422);
      await getPool().query(
        "UPDATE services SET name='New name',price_minor=5000,duration_minutes=60 WHERE id=$1",
        [f.serviceId],
      );
      await getPool().query(
        "UPDATE professional_locations SET label='New label' WHERE id=$1",
        [f.locationId],
      );
      const saved = (await json(await read(f.client.cookie, first.data.id)))
        .data;
      expect(saved.service).toEqual(first.data.service);
      expect(saved.professional).toEqual(first.data.professional);
      const listed = await api(bookings.GET, "GET", path + "?view=upcoming", {
        cookie: f.client.cookie,
      });
      expect((await json(listed)).data[0].professional).toEqual(
        first.data.professional,
      );
      expect(saved.location).toEqual(first.data.location);
    });

    it("rechecks availability after a concurrent schedule replacement releases the profile lock", async () => {
      const f = await setup();
      expect((await json(await slotList(f))).data.length).toBeGreaterThan(0);
      const tx = await getPool().connect();
      let response: ReturnType<typeof create> | undefined;
      try {
        await tx.query("BEGIN");
        const {
          rows: [locker],
        } = await tx.query("SELECT pg_backend_pid() AS pid");
        await tx.query(
          "SELECT id FROM professional_profiles WHERE id=$1 FOR UPDATE",
          [f.professionalId],
        );
        response = create(f);
        await vi.waitFor(async () => {
          const {
            rows: [state],
          } = await getPool().query(
            "SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE $1::int = ANY(pg_blocking_pids(pid))) AS blocked",
            [locker.pid],
          );
          expect(state.blocked).toBe(true);
        });
        await tx.query("DELETE FROM working_hours WHERE professional_id=$1", [
          f.professionalId,
        ]);
        await tx.query("COMMIT");
      } finally {
        await tx.query("ROLLBACK");
        tx.release();
      }
      expect((await response!).status).toBe(409);
      expect((await json(await slotList(f))).data).toEqual([]);
    });

    it("enforces participants, lifecycle timing and cancellation releases a slot", async () => {
      const f = await setup();
      const outsider = await account("CLIENT");
      const unverified = await account("CLIENT", false);
      expect(
        (await create(f, {}, crypto.randomUUID(), unverified.cookie)).status,
      ).toBe(403);
      expect(
        (await create(f, {}, crypto.randomUUID(), f.pro.cookie)).status,
      ).toBe(403);
      const { data } = await json(await create(f));
      expect((await read(outsider.cookie, data.id)).status).toBe(404);
      expect((await action(f.client.cookie, data.id, "confirm")).status).toBe(
        403,
      );
      expect((await action(f.pro.cookie, data.id, "confirm")).status).toBe(200);
      expect((await action(f.pro.cookie, data.id, "confirm")).status).toBe(409);
      expect((await action(f.pro.cookie, data.id, "complete")).status).toBe(
        409,
      );
      expect((await action(f.pro.cookie, data.id, "no-show")).status).toBe(409);
      const cancelled = await action(f.client.cookie, data.id, "cancel", {
        reason: "Plans changed",
      });
      expect((await json(cancelled)).data).toMatchObject({
        status: "cancelled",
        cancellationReason: "Plans changed",
        cancelledByUserId: f.client.id,
      });
      expect((await action(f.client.cookie, data.id, "cancel")).status).toBe(
        409,
      );
      const replacement = (await json(await create(f))).data;
      const laterBooking = (
        await json(await create(f, { startsAt: later(f.startsAt, 30) }))
      ).data;
      const query = path + "?view=upcoming&limit=1";
      const page = await json(
        await api(bookings.GET, "GET", query, { cookie: f.pro.cookie }),
      );
      expect(page.data).toMatchObject([{ id: replacement.id }]);
      const next = await api(
        bookings.GET,
        "GET",
        query + "&cursor=" + page.meta.nextCursor,
        { cookie: f.pro.cookie },
      );
      expect((await json(next)).data).toMatchObject([{ id: laterBooking.id }]);
      expect(
        (await action(f.pro.cookie, replacement.id, "confirm")).status,
      ).toBe(200);
      await getPool().query(
        "UPDATE bookings SET starts_at=now()-interval '3 hours', ends_at=now()-interval '150 minutes' WHERE id=$1",
        [replacement.id],
      );
      expect(
        (await json(await action(f.pro.cookie, replacement.id, "no-show"))).data
          .status,
      ).toBe("no_show");
      const past = await api(
        bookings.GET,
        "GET",
        path + "?view=past&status=no_show",
        { cookie: f.client.cookie },
      );
      expect((await json(past)).data).toMatchObject([{ id: replacement.id }]);
      await getPool().query(
        "UPDATE users SET status='disabled',disabled_at=now() WHERE id=$1",
        [f.pro.id],
      );
      expect((await action(f.pro.cookie, data.id, "confirm")).status).toBe(401);
      expect((await slotList(f)).status).toBe(404);
    });

    it("allows unverified professionals to offer slots and clients to book only while verification is paused", async () => {
      const f = await setup();
      await getPool().query(
        "UPDATE users SET email_verified=false WHERE id IN ($1,$2)",
        [f.client.id, f.pro.id],
      );
      const setting = vi
        .spyOn(env, "getEmailVerificationEnv")
        .mockReturnValue({ EMAIL_VERIFICATION_REQUIRED: false });
      try {
        expect((await json(await slotList(f))).data[0].startsAt).toBe(
          f.startsAt,
        );
        expect((await create(f)).status).toBe(201);
        setting.mockReturnValue({ EMAIL_VERIFICATION_REQUIRED: true });
        expect((await slotList(f)).status).toBe(404);
        expect((await create(f)).status).toBe(403);
      } finally {
        setting.mockRestore();
      }
    });

    it("closes a request an hour before the visit and offers no time too near to answer", async () => {
      const f = await setup();
      await getPool().query(
        "UPDATE working_hours SET start_time='00:00', end_time='24:00' WHERE professional_id=$1",
        [f.professionalId],
      );
      const asked = Date.now();
      const open = await api(
        availability.GET,
        "GET",
        `/api/v1/professionals/${f.identifier}/services/${f.serviceId}/availability?limit=1&locationId=${f.locationId}`,
        { params: { identifier: f.identifier, serviceId: f.serviceId } },
      );
      const soonest: string = (await json(open)).data[0].startsAt;
      // An hour before the visit, plus the default 30 minutes to answer.
      const ahead = (Date.parse(soonest) - asked) / 60_000;
      expect(ahead).toBeGreaterThanOrEqual(90);
      expect(ahead).toBeLessThan(140);

      const near = (await json(await create(f, { startsAt: soonest }))).data;
      expect(near.pendingExpiresAt).toBe(later(soonest, -60));
      expect((await create(f, { startsAt: later(soonest, -60) })).status).toBe(
        409,
      );

      const far = (await json(await create(f))).data;
      const hours = (Date.parse(far.pendingExpiresAt) - asked) / 3_600_000;
      expect(hours).toBeCloseTo(24, 1);
    });

    it("expires stale holds without waiting for a job and never confirms an expired booking", async () => {
      const f = await setup();
      const first = (await json(await create(f))).data;
      await getPool().query(
        "UPDATE bookings SET pending_expires_at=now()-interval '1 minute' WHERE id=$1",
        [first.id],
      );
      expect(
        (await json(await slotList(f, f.locationId))).data[0].startsAt,
      ).toBe(f.startsAt);
      const second = (await json(await create(f))).data;
      expect(second.id).not.toBe(first.id);
      expect(
        (await json(await read(f.client.cookie, first.id))).data,
      ).toMatchObject({
        status: "cancelled",
        cancellationReason: "reservation_expired",
      });
      await getPool().query(
        "UPDATE bookings SET pending_expires_at=now()-interval '1 minute' WHERE id=$1",
        [second.id],
      );
      const [confirm] = await Promise.all([
        action(f.pro.cookie, second.id, "confirm"),
        expirePendingBookings(10),
      ]);
      expect(confirm.status).toBe(409);
      expect(await expirePendingBookings(10)).toBe(0);
      const saved = (await json(await read(f.pro.cookie, second.id))).data;
      expect(
        saved.history.map((item: { toStatus: string }) => item.toStatus),
      ).toEqual(["pending", "cancelled"]);
    });

    it("runs all maintenance workers with the dedicated login and rejects unrelated access", async () => {
      const f = await setup();
      const { data: hold } = await json(await create(f));
      const owner = getPool();
      await owner.query(
        "UPDATE bookings SET pending_expires_at=now()-interval '1 minute' WHERE id=$1",
        [hold.id],
      );
      await owner.query(
        `INSERT INTO media_assets (owner_id, storage_key, mime_type, size_bytes, purpose, upload_expires_at, cleanup_after, staging_bytes, reserved_bytes)
         VALUES ($1, 'media/verified/test/first.png', 'image/png', 10, 'portfolio', now(), now(), 10, 20),
                ($1, 'media/verified/test/second.png', 'image/png', 10, 'portfolio', now(), now(), 10, 20)`,
        [f.pro.id],
      );
      await owner.query(
        "INSERT INTO rate_limits (key, count, last_request) VALUES ('maintenance-stale-test', 1, 0)",
      );
      await owner.query(
        readFileSync("scripts/sql/maintenance-role.sql", "utf8"),
      );
      const url = new URL(TEST_DATABASE_URL!);
      url.username = "styleup_maintenance";
      url.password = "isolated-maintenance-test-password";
      const worker = new Pool({ connectionString: url.toString(), max: 1 });
      try {
        await owner.query(
          "ALTER ROLE styleup_maintenance PASSWORD 'isolated-maintenance-test-password'",
        );
        const restricted = drizzle(worker, { schema, casing: "snake_case" });
        const db = vi.spyOn(database, "getDb").mockReturnValue(restricted);
        try {
          expect(await expirePendingBookings(100)).toBe(1);
          expect(await expirePendingBookings(100)).toBe(0);
          const media = createMediaService({
            database: () => restricted,
            storage: () => new TestStorage(),
          });
          expect(await media.cleanup(25)).toEqual({
            examined: 2,
            cleaned: 2,
            failed: 0,
          });
          expect(await media.cleanup(25)).toEqual({
            examined: 0,
            cleaned: 0,
            failed: 0,
          });
          expect(await pruneStaleRateLimits(1000)).toBe(1);
          expect(await pruneStaleRateLimits(1000)).toBe(0);
        } finally {
          db.mockRestore();
        }
        for (const command of [
          "SELECT id FROM users",
          "DELETE FROM media_assets",
          "UPDATE bookings SET starts_at = now()",
          "UPDATE rate_limits SET count = 0",
          "DELETE FROM audit_logs",
        ]) {
          await expect(worker.query(command)).rejects.toMatchObject({
            code: "42501",
          });
        }
      } finally {
        await worker.end();
        // PostgreSQL 16+ only lets a role with that role's privileges run DROP
        // OWNED. A Neon-style owner created the role but holds ADMIN without
        // INHERIT, so it grants itself an inheriting membership first.
        await owner.query(
          "GRANT styleup_maintenance TO CURRENT_USER WITH INHERIT TRUE",
        );
        await owner.query(
          "DROP OWNED BY styleup_maintenance; DROP ROLE styleup_maintenance",
        );
      }
    });

    it("books through a Look, preserves references, and populates completed GlowID history privately", async () => {
      const f = await setup();
      const objects = new TestStorage();
      const media = createMediaService({
        storage: () => objects,
        database: getTestDb,
        getLimits: () => mediaEnvSchema.parse({}),
      });
      const bytes = await sharp({
        create: { width: 20, height: 20, channels: 3, background: "#89abc1" },
      })
        .png()
        .toBuffer();
      async function upload(
        user: Fixture["pro"],
        purpose: "portfolio" | "appointment_reference",
        visibility: "public" | "private",
      ) {
        const record = await media.authorizeUpload(
          user,
          {
            contentType: "image/png",
            sizeBytes: bytes.length,
            purpose,
            visibility,
          },
          "test-request",
        );
        objects.objects.set(new URL(record.upload.url).pathname.slice(1), {
          contentType: "image/png",
          bytes,
        });
        return (
          await media.completeUpload(user, record.asset.id, "test-request")
        ).id;
      }
      const image = await upload(f.pro, "portfolio", "public");
      const selectedImage = await upload(f.pro, "portfolio", "public");
      const privateId = await upload(
        f.client,
        "appointment_reference",
        "private",
      );
      const {
        rows: [look],
      } = await getPool().query<{ id: string; publicId: string }>(
        "INSERT INTO looks (public_id,professional_id,world_id,title,status,published_at) VALUES ($1,$2,$3,$4,'published',now()) RETURNING id,public_id AS \"publicId\"",
        ["test-look-embedded", f.professionalId, f.worldId, "Original title"],
      );
      await getPool().query(
        "INSERT INTO look_media (look_id,media_id) VALUES ($1,$2)",
        [look!.id, image],
      );
      await getPool().query(
        "INSERT INTO look_services (look_id,service_id,professional_id,world_id) VALUES ($1,$2,$3,$4)",
        [look!.id, f.serviceId, f.professionalId, f.worldId],
      );
      const selectedPublicId = "test-look-selected";
      await getPool().query(
        `WITH selected AS (
          INSERT INTO looks (public_id,professional_id,world_id,title,status,published_at)
          VALUES ($1,$2,$3,'Selected style','published',now()) RETURNING id
        ) INSERT INTO look_media (look_id,media_id) SELECT id,$4 FROM selected`,
        [selectedPublicId, f.professionalId, f.worldId, selectedImage],
      );
      const params = { identifier: f.identifier, serviceId: f.serviceId };
      const standalone = await api(
        entry.GET,
        "GET",
        "/api/v1/professionals/" +
          f.identifier +
          "/services/" +
          f.serviceId +
          "/booking",
        { params },
      );
      expect((await json(standalone)).data.nextAvailableAt).toBeTruthy();
      const link = await api(
        embedded.GET,
        "GET",
        "/api/v1/looks/" + look!.publicId + "/booking/" + f.serviceId,
        { params: { lookId: look!.publicId, serviceId: f.serviceId } },
      );
      expect((await json(link)).data).toMatchObject({
        lookPublicId: look!.publicId,
        priceMinor: 2500,
      });
      for (const [handler, url] of [
        [feed.GET, "/api/v1/feed"],
        [portfolio.GET, "/api/v1/professionals/" + f.identifier + "/portfolio"],
      ] as const) {
        const value = await api(handler, "GET", url, {
          params: { identifier: f.identifier },
        });
        expect(
          (await json(value)).data.find(
            (item: { publicId: string }) => item.publicId === look!.publicId,
          )?.booking.nextAvailableAt,
        ).toBeTruthy();
      }
      expect(
        (
          await json(
            await api(
              profile.GET,
              "GET",
              "/api/v1/professionals/" + f.identifier,
              { params: { identifier: f.identifier } },
            ),
          )
        ).data.booking.nextAvailableAt,
      ).toBeTruthy();
      const other = await account("CLIENT");
      const pending = await media.authorizeUpload(
        f.client,
        {
          contentType: "image/png",
          sizeBytes: bytes.length,
          purpose: "appointment_reference",
          visibility: "private",
        },
        "test-request",
      );
      expect(
        (await create(f, { referenceMediaIds: [pending.asset.id] })).status,
      ).toBe(422);
      expect(
        (
          await create(
            f,
            { referenceMediaIds: [privateId] },
            crypto.randomUUID(),
            other.cookie,
          )
        ).status,
      ).toBe(422);
      const response = await create(f, {
        lookPublicId: look!.publicId,
        referenceLookPublicId: selectedPublicId,
        referenceMediaIds: [privateId],
      });
      expect(response.status).toBe(201);
      const { data } = await json(response);
      expect(
        data.references.map(({ mediaId }: { mediaId: string }) => mediaId),
      ).toEqual([image, selectedImage, privateId]);
      expect(data.references[0].lookTitle).toBe("Original title");
      expect(data.references[1].lookTitle).toBe("Selected style");
      expect(
        (
          await api(mediaRoute.GET, "GET", "/api/v1/media/" + privateId, {
            params: { mediaId: privateId },
            cookie: f.pro.cookie,
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await api(
            reference.GET,
            "GET",
            path + "/" + data.id + "/references/" + privateId,
            {
              params: { bookingId: data.id, mediaId: privateId },
              cookie: other.cookie,
            },
          )
        ).status,
      ).toBe(404);
      expect(
        (await media.getMedia(f.pro, privateId, data.id)).download,
      ).toBeTruthy();
      await expect(
        media.deleteMedia(f.client, privateId, "test-request"),
      ).rejects.toMatchObject({ status: 409 });
      await getPool().query(
        "UPDATE looks SET title='Changed',status='archived' WHERE id=$1",
        [look!.id],
      );
      await getPool().query("DELETE FROM look_media WHERE look_id=$1", [
        look!.id,
      ]);
      expect(
        (await json(await read(f.pro.cookie, data.id))).data.references[0]
          .lookTitle,
      ).toBe("Original title");
      expect((await action(f.pro.cookie, data.id, "confirm")).status).toBe(200);
      await getPool().query(
        "UPDATE bookings SET starts_at=now()-interval '2 hours', ends_at=now()-interval '90 minutes' WHERE id=$1",
        [data.id],
      );
      expect((await action(f.pro.cookie, data.id, "complete")).status).toBe(
        200,
      );
      const past = await api(
        history.GET,
        "GET",
        "/api/v1/clients/me/history?limit=1",
        { cookie: f.client.cookie },
      );
      expect((await json(past)).data).toMatchObject([
        { id: data.id, status: "completed" },
      ]);
      const me = await api(clientProfile.GET, "GET", "/api/v1/clients/me", {
        cookie: f.client.cookie,
      });
      expect((await json(me)).data.history).toMatchObject({
        available: true,
        items: [{ id: data.id }],
      });
      await getPool().query(
        "UPDATE client_profiles SET is_public=true WHERE user_id=$1",
        [f.client.id],
      );
      const publicGlow = await api(
        glow.GET,
        "GET",
        "/api/v1/glow-id/" + f.client.glowId,
        { params: { identifier: f.client.glowId }, origin },
      );
      expect((await json(publicGlow)).data).not.toHaveProperty("history");
    });
  },
);
