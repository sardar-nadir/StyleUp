/**
 * Database-level integrity rules, executed against a real PostgreSQL.
 * Skipped unless TEST_DATABASE_URL is set (see tests/db/global-setup.ts).
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  closePool,
  dbEnabled,
  failure,
  getPool,
  insertLocation,
  insertMedia,
  insertProfessional,
  insertService,
  insertUser,
  insertWorld,
  resetData,
} from "./helpers";

const UNKNOWN = "00000000-0000-4000-8000-000000000001";

describe.skipIf(!dbEnabled)("integrity constraints", () => {
  beforeEach(resetData);
  afterAll(closePool);

  describe("extensions", () => {
    it("has btree_gist and pg_trgm installed", async () => {
      const { rows } = await getPool().query<{ extname: string }>(
        `SELECT extname FROM pg_extension WHERE extname IN ('btree_gist','pg_trgm') ORDER BY 1`,
      );
      expect(rows.map((r) => r.extname)).toEqual(["btree_gist", "pg_trgm"]);
    });
  });

  describe("users", () => {
    it("rejects duplicate emails regardless of case", async () => {
      await getPool().query(
        `INSERT INTO users (name, email) VALUES ('A', 'Ann@Example.com')`,
      );
      const error = await failure(
        `INSERT INTO users (name, email) VALUES ('B', 'ann@example.com')`,
      );
      expect(error?.kind).toBe("unique_violation");
    });

    it("requires a disabled timestamp for disabled accounts", async () => {
      const error = await failure(
        `INSERT INTO users (name, email, status) VALUES ('A', 'a@example.com', 'disabled')`,
      );
      expect(error).toMatchObject({
        kind: "check_violation",
        constraint: "users_disabled_consistency",
      });
    });
  });

  describe("GlowID", () => {
    it("rejects a duplicate GlowID", async () => {
      const [a, b] = [await insertUser(), await insertUser()];
      await getPool().query(
        `INSERT INTO glow_ids (user_id, glow_id) VALUES ($1, 'a.b')`,
        [a],
      );
      const error = await failure(
        `INSERT INTO glow_ids (user_id, glow_id) VALUES ($1, 'a.b')`,
        [b],
      );
      expect(error?.kind).toBe("unique_violation");
    });

    it("allows only one GlowID per user", async () => {
      const user = await insertUser();
      await getPool().query(
        `INSERT INTO glow_ids (user_id, glow_id) VALUES ($1, 'first_id')`,
        [user],
      );
      const error = await failure(
        `INSERT INTO glow_ids (user_id, glow_id) VALUES ($1, 'second_id')`,
        [user],
      );
      expect(error?.kind).toBe("unique_violation");
    });

    it.each([
      "ab",
      "UPPER_case",
      "has space",
      "-leading",
      ".leading",
      "a".repeat(31),
    ])("rejects the malformed GlowID %j", async (value) => {
      const error = await failure(
        `INSERT INTO glow_ids (user_id, glow_id) VALUES ($1, $2)`,
        [await insertUser(), value],
      );
      expect(error).toMatchObject({
        kind: "check_violation",
        constraint: "glow_ids_format",
      });
    });

    it("cannot be changed or deleted once assigned", async () => {
      const user = await insertUser();
      await getPool().query(
        `INSERT INTO glow_ids (user_id, glow_id) VALUES ($1, 'stable_id')`,
        [user],
      );
      expect(
        (await failure(`UPDATE glow_ids SET glow_id = 'other_id'`))?.kind,
      ).toBe("restrict_violation");
      expect((await failure(`DELETE FROM glow_ids`))?.kind).toBe(
        "restrict_violation",
      );
    });
  });

  describe("foreign keys", () => {
    it("rejects a profile for a user that does not exist", async () => {
      const error = await failure(
        `INSERT INTO client_profiles (user_id, display_name) VALUES ($1, 'x')`,
        [UNKNOWN],
      );
      expect(error?.kind).toBe("foreign_key_violation");
    });

    it("blocks hard-deleting a user who has a profile (disable instead)", async () => {
      const user = await insertUser();
      await getPool().query(
        `INSERT INTO client_profiles (user_id, display_name) VALUES ($1, 'x')`,
        [user],
      );
      expect(
        (await failure(`DELETE FROM users WHERE id = $1`, [user]))?.kind,
      ).toBe("restrict_violation");
    });

    it("removes sessions and accounts with the user", async () => {
      const user = await insertUser();
      await getPool().query(
        `INSERT INTO sessions (user_id, token, expires_at) VALUES ($1, 'tok-1', now() + interval '1 day')`,
        [user],
      );
      await getPool().query(`DELETE FROM users WHERE id = $1`, [user]);
      const { rowCount } = await getPool().query(`SELECT 1 FROM sessions`);
      expect(rowCount).toBe(0);
    });
  });

  describe("services", () => {
    it("rejects a service in a world the professional has not joined", async () => {
      const joined = await insertWorld();
      const other = await insertWorld();
      const pro = await insertProfessional([joined]);
      const error = await failure(
        `INSERT INTO services (professional_id, world_id, name, price_minor, currency, duration_minutes)
         VALUES ($1, $2, 'x', 1000, 'GBP', 30)`,
        [pro.id, other],
      );
      expect(error?.kind).toBe("foreign_key_violation");
    });

    it.each([
      ["negative price", -1, "GBP", 30, "services_price_valid"],
      ["absurd price", 100000001, "GBP", 30, "services_price_valid"],
      ["lower-case currency", 1000, "gbp", 30, "services_currency_format"],
      ["two-letter currency", 1000, "GB", 30, "services_currency_format"],
      ["zero duration", 1000, "GBP", 0, "services_duration_valid"],
      ["4 minute duration", 1000, "GBP", 4, "services_duration_valid"],
      ["13 hour duration", 1000, "GBP", 721, "services_duration_valid"],
    ])("rejects %s", async (_label, price, currency, minutes, constraint) => {
      const world = await insertWorld();
      const pro = await insertProfessional([world]);
      const error = await failure(
        `INSERT INTO services (professional_id, world_id, name, price_minor, currency, duration_minutes)
         VALUES ($1, $2, 'x', $3, $4, $5)`,
        [pro.id, world, price, currency, minutes],
      );
      expect(error).toMatchObject({ kind: "check_violation", constraint });
    });

    it("accepts a free service and the duration bounds", async () => {
      const world = await insertWorld();
      const pro = await insertProfessional([world]);
      for (const [price, minutes] of [
        [0, 5],
        [100000000, 720],
      ]) {
        expect(
          await failure(
            `INSERT INTO services (professional_id, world_id, name, price_minor, currency, duration_minutes)
             VALUES ($1, $2, 'x', $3, 'GBP', $4)`,
            [pro.id, world, price, minutes],
          ),
        ).toBeNull();
      }
    });
  });

  describe("locations", () => {
    it("allows only one primary location per professional", async () => {
      const pro = await insertProfessional();
      const insert = (primary: boolean) =>
        failure(
          `INSERT INTO professional_locations (professional_id, label, city, country_code, is_primary)
           VALUES ($1, 'L', 'London', 'GB', $2)`,
          [pro.id, primary],
        );
      expect(await insert(true)).toBeNull();
      expect(await insert(false)).toBeNull();
      expect((await insert(true))?.kind).toBe("unique_violation");
    });

    it("requires latitude and longitude together", async () => {
      const pro = await insertProfessional();
      const error = await failure(
        `INSERT INTO professional_locations (professional_id, label, city, country_code, latitude)
         VALUES ($1, 'L', 'London', 'GB', 51.5)`,
        [pro.id],
      );
      expect(error?.kind).toBe("check_violation");
    });
  });

  describe("waitlist", () => {
    it("rejects a duplicate entry for the same user, world and side", async () => {
      const world = await insertWorld();
      const user = await insertUser();
      const insert = (type: string) =>
        failure(
          `INSERT INTO world_waitlist (world_id, user_id, participant_type) VALUES ($1, $2, $3)`,
          [world, user, type],
        );
      expect(await insert("client")).toBeNull();
      expect(await insert("client")).toMatchObject({
        kind: "unique_violation",
        constraint: "world_waitlist_identity_key",
      });
    });

    it("allows the same user on the other side or in another world", async () => {
      const [w1, w2] = [await insertWorld(), await insertWorld()];
      const user = await insertUser();
      for (const [world, type] of [
        [w1, "client"],
        [w1, "professional"],
        [w2, "client"],
      ]) {
        expect(
          await failure(
            `INSERT INTO world_waitlist (world_id, user_id, participant_type) VALUES ($1, $2, $3)`,
            [world, user, type],
          ),
        ).toBeNull();
      }
    });
  });

  describe("looks", () => {
    it("rejects media that belongs to a different user than the Look's owner", async () => {
      const world = await insertWorld();
      const owner = await insertProfessional([world]);
      const stranger = await insertUser();
      const {
        rows: [look],
      } = await getPool().query<{ id: string }>(
        `INSERT INTO looks (public_id, professional_id, world_id, title)
         VALUES ('look_abcd1234', $1, $2, 'Fade') RETURNING id`,
        [owner.id, world],
      );
      const error = await failure(
        `INSERT INTO look_media (look_id, media_id, position) VALUES ($1, $2, 0)`,
        [look!.id, await insertMedia(stranger)],
      );
      expect(error?.kind).toBe("check_violation");

      expect(
        await failure(
          `INSERT INTO look_media (look_id, media_id, position) VALUES ($1, $2, 0)`,
          [look!.id, await insertMedia(owner.userId)],
        ),
      ).toBeNull();
    });

    it("requires a publish timestamp for published Looks", async () => {
      const world = await insertWorld();
      const pro = await insertProfessional([world]);
      const error = await failure(
        `INSERT INTO looks (public_id, professional_id, world_id, title, status)
         VALUES ('look_abcd1234', $1, $2, 'Fade', 'published')`,
        [pro.id, world],
      );
      expect(error?.constraint).toBe("looks_published_has_timestamp");
    });

    it("rejects tagging a service of another professional", async () => {
      const world = await insertWorld();
      const [a, b] = [
        await insertProfessional([world]),
        await insertProfessional([world]),
      ];
      const {
        rows: [look],
      } = await getPool().query<{ id: string }>(
        `INSERT INTO looks (public_id, professional_id, world_id, title)
         VALUES ('look_abcd1234', $1, $2, 'Fade') RETURNING id`,
        [a.id, world],
      );
      const service = await insertService(b.id, world);
      const error = await failure(
        `INSERT INTO look_services (look_id, service_id, professional_id, world_id) VALUES ($1, $2, $3, $4)`,
        [look!.id, service, a.id, world],
      );
      expect(error?.kind).toBe("foreign_key_violation");
    });
  });

  describe("media", () => {
    it.each([
      [
        "non-image MIME",
        `'application/pdf'`,
        "1024",
        "media_assets_mvp_images_only",
      ],
      ["zero size", `'image/png'`, "0", "media_assets_size_valid"],
      ["oversized file", `'image/png'`, "104857601", "media_assets_size_valid"],
    ])("rejects %s", async (_label, mime, size, constraint) => {
      const error = await failure(
        `INSERT INTO media_assets (owner_id, storage_key, mime_type, size_bytes)
         VALUES ($1, 'k/1', ${mime}, ${size})`,
        [await insertUser()],
      );
      expect(error).toMatchObject({ kind: "check_violation", constraint });
    });

    it("is private and pending by default, and verified needs a timestamp", async () => {
      const media = await insertMedia(await insertUser());
      const { rows } = await getPool().query(
        `SELECT status, visibility FROM media_assets WHERE id = $1`,
        [media],
      );
      expect(rows[0]).toEqual({ status: "pending", visibility: "private" });
      const error = await failure(
        `UPDATE media_assets SET status = 'verified' WHERE id = $1`,
        [media],
      );
      expect(error?.constraint).toBe("media_assets_lifecycle_consistency");
    });
  });

  describe("working hours", () => {
    const insert = (
      professionalId: string,
      locationId: string | null,
      day: number,
      start: string,
      end: string,
    ) =>
      failure(
        `INSERT INTO working_hours (professional_id, location_id, day_of_week, start_time, end_time)
         VALUES ($1, $2, $3, $4, $5)`,
        [professionalId, locationId, day, start, end],
      );

    it("rejects an invalid weekday and a reversed range", async () => {
      const pro = await insertProfessional();
      expect(
        (await insert(pro.id, null, 8, "09:00", "17:00"))?.constraint,
      ).toBe("working_hours_day_valid");
      expect(
        (await insert(pro.id, null, 1, "17:00", "09:00"))?.constraint,
      ).toBe("working_hours_interval_valid");
      expect((await insert(pro.id, null, 1, "09:00", "09:00"))?.kind).toBe(
        "check_violation",
      );
    });

    it("rejects overlapping ranges, accepts adjacent ones", async () => {
      const pro = await insertProfessional();
      expect(await insert(pro.id, null, 1, "09:00", "12:00")).toBeNull();
      expect((await insert(pro.id, null, 1, "11:00", "14:00"))?.kind).toBe(
        "exclusion_violation",
      );
      expect(await insert(pro.id, null, 1, "12:00", "14:00")).toBeNull();
      expect(await insert(pro.id, null, 2, "09:00", "12:00")).toBeNull();
    });

    it("rejects a location that belongs to another professional", async () => {
      const [a, b] = [await insertProfessional(), await insertProfessional()];
      const location = await insertLocation(b.id);
      expect((await insert(a.id, location, 1, "09:00", "12:00"))?.kind).toBe(
        "foreign_key_violation",
      );
    });
  });

  describe("availability exceptions", () => {
    it("requires paired times, and times for an 'available' exception", async () => {
      const pro = await insertProfessional();
      const insert = (type: string, start: string | null, end: string | null) =>
        failure(
          `INSERT INTO availability_exceptions (professional_id, date, type, start_time, end_time)
           VALUES ($1, '2030-01-01', $2, $3, $4)`,
          [pro.id, type, start, end],
        );
      expect((await insert("unavailable", "09:00", null))?.constraint).toBe(
        "availability_exceptions_times_paired",
      );
      expect((await insert("available", null, null))?.constraint).toBe(
        "availability_exceptions_available_needs_times",
      );
      expect((await insert("unavailable", "10:00", "09:00"))?.constraint).toBe(
        "availability_exceptions_interval_valid",
      );
      expect(await insert("unavailable", null, null)).toBeNull();
    });
  });

  describe("audit log", () => {
    it("is append-only", async () => {
      await getPool().query(
        `INSERT INTO audit_logs (action, resource_type) VALUES ('user.disabled', 'user')`,
      );
      expect(
        (await failure(`UPDATE audit_logs SET action = 'x.y'`))?.kind,
      ).toBe("restrict_violation");
      expect((await failure(`DELETE FROM audit_logs`))?.kind).toBe(
        "restrict_violation",
      );
      expect((await failure(`TRUNCATE audit_logs`))?.kind).toBe(
        "restrict_violation",
      );
    });

    it("validates the action name and metadata shape", async () => {
      expect(
        (
          await failure(
            `INSERT INTO audit_logs (action, resource_type) VALUES ('NotDotted', 'user')`,
          )
        )?.kind,
      ).toBe("check_violation");
      expect(
        (
          await failure(
            `INSERT INTO audit_logs (action, resource_type, metadata) VALUES ('a.b', 'user', '[]')`,
          )
        )?.kind,
      ).toBe("check_violation");
    });

    it("blocks deleting a user who has audit entries", async () => {
      const user = await insertUser();
      await getPool().query(
        `INSERT INTO audit_logs (actor_user_id, action, resource_type) VALUES ($1, 'a.b', 'user')`,
        [user],
      );
      // ON DELETE RESTRICT reports SQLSTATE 23001 (NO ACTION would be 23503).
      const error = await failure(`DELETE FROM users WHERE id = $1`, [user]);
      expect(error?.kind).toBe("restrict_violation");
    });
  });
});
