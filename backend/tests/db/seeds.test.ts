/**
 * Seed behaviour against a real PostgreSQL. Skipped unless TEST_DATABASE_URL is set.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  BEAUTY_WORLD_SEEDS,
  seedBeautyWorlds,
} from "@/infrastructure/db/seeds/beauty-worlds";
import { seedDevFixtures } from "@/infrastructure/db/seeds/dev-fixtures";

import { closePool, dbEnabled, getPool, getTestDb, resetData } from "./helpers";

const worldRows = () =>
  getPool().query(
    `SELECT slug, booking_enabled, content_enabled, waitlist_enabled FROM beauty_worlds ORDER BY sort_order`,
  );

describe.skipIf(!dbEnabled)("seeds", () => {
  beforeEach(resetData);
  afterAll(closePool);

  it("seeds the six worlds, with only Hair bookable", async () => {
    await seedBeautyWorlds(getTestDb());
    const { rows } = await worldRows();
    expect(rows.map((r) => r.slug)).toEqual(
      BEAUTY_WORLD_SEEDS.map((w) => w.slug),
    );
    expect(rows).toHaveLength(6);
    expect(rows.filter((r) => r.booking_enabled).map((r) => r.slug)).toEqual([
      "hair",
    ]);
    expect(rows.filter((r) => r.waitlist_enabled)).toHaveLength(5);
  });

  it("is idempotent when run twice", async () => {
    await seedBeautyWorlds(getTestDb());
    await seedBeautyWorlds(getTestDb());
    const { rowCount } = await worldRows();
    expect(rowCount).toBe(6);
  });

  it("does not overwrite capability flags changed by an operator", async () => {
    await seedBeautyWorlds(getTestDb());
    await getPool().query(
      `UPDATE beauty_worlds SET booking_enabled = true, waitlist_enabled = false WHERE slug = 'nails'`,
    );
    await seedBeautyWorlds(getTestDb());
    const { rows } = await getPool().query(
      `SELECT booking_enabled, waitlist_enabled FROM beauty_worlds WHERE slug = 'nails'`,
    );
    expect(rows[0]).toEqual({ booking_enabled: true, waitlist_enabled: false });
  });

  it("dev fixtures are idempotent and create no credentials", async () => {
    await seedBeautyWorlds(getTestDb());
    await seedDevFixtures(getTestDb());
    const first = await getPool().query(`SELECT count(*)::int AS n FROM users`);
    await seedDevFixtures(getTestDb());
    const second = await getPool().query(
      `SELECT count(*)::int AS n FROM users`,
    );
    expect(second.rows[0].n).toBe(first.rows[0].n);
    expect(first.rows[0].n).toBeGreaterThan(0);

    const accounts = await getPool().query(`SELECT 1 FROM accounts`);
    expect(accounts.rowCount).toBe(0);
    const admins = await getPool().query(
      `SELECT 1 FROM users WHERE role = 'ADMIN'`,
    );
    expect(admins.rowCount).toBe(0);
  });
});
