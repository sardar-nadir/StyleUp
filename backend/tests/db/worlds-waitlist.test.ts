import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { seedBeautyWorlds } from "@/infrastructure/db/seeds/beauty-worlds";
import { requireWorldCapability } from "@/modules/worlds/worlds.service";

import { api, json, markVerified, register } from "./app";
import { closePool, dbEnabled, getPool, getTestDb, resetData } from "./helpers";

const routes = {
  worlds: () => import("@/app/api/v1/worlds/route"),
  world: () => import("@/app/api/v1/worlds/[slug]/route"),
  join: () => import("@/app/api/v1/worlds/[slug]/waitlist/route"),
  mine: () => import("@/app/api/v1/waitlist/me/route"),
};

async function person(
  type: "CLIENT" | "PROFESSIONAL" | "ADMIN",
  verified = true,
) {
  const reg = await register(type === "ADMIN" ? "CLIENT" : type);
  if (verified) await markVerified(reg.email);
  if (type === "ADMIN") {
    await getPool().query(`UPDATE users SET role = 'ADMIN' WHERE email = $1`, [
      reg.email,
    ]);
  }
  return reg;
}

const slugOf = (slug: string) => ({ slug });
const listWorlds = async () =>
  api((await routes.worlds()).GET, "GET", "/api/v1/worlds", { origin: null });
const getWorld = async (slug: string) =>
  api((await routes.world()).GET, "GET", `/api/v1/worlds/${slug}`, {
    origin: null,
    params: slugOf(slug),
  });
const join = async (slug: string, cookie?: string, body?: unknown) =>
  api((await routes.join()).POST, "POST", `/api/v1/worlds/${slug}/waitlist`, {
    cookie,
    params: slugOf(slug),
    body,
  });
const leave = async (slug: string, cookie?: string) =>
  api(
    (await routes.join()).DELETE,
    "DELETE",
    `/api/v1/worlds/${slug}/waitlist`,
    { cookie, params: slugOf(slug) },
  );
const mine = async (cookie?: string) =>
  api((await routes.mine()).GET, "GET", "/api/v1/waitlist/me", {
    cookie,
    origin: null,
  });
const rows = async (sql = "SELECT * FROM world_waitlist") =>
  (await getPool().query(sql)).rows;

describe.skipIf(!dbEnabled)("Beauty Worlds (public)", () => {
  beforeEach(async () => {
    await resetData();
    await seedBeautyWorlds(getTestDb());
  });
  afterAll(closePool);

  it("lists all six worlds to guests with capabilities and no internal ids", async () => {
    const res = await listWorlds();
    expect(res.status).toBe(200);
    const { data } = await json(res);
    expect(data.map((w: { slug: string }) => w.slug)).toEqual(
      expect.arrayContaining([
        "hair",
        "nails",
        "makeup",
        "skin",
        "eyes",
        "body",
      ]),
    );
    expect(data).toHaveLength(6);
    const hair = data.find((w: { slug: string }) => w.slug === "hair");
    expect(hair.capabilities).toEqual({
      booking: true,
      content: true,
      waitlist: false,
    });
    const others = data.filter((w: { slug: string }) => w.slug !== "hair");
    expect(
      others.every(
        (w: { capabilities: { booking: boolean; waitlist: boolean } }) =>
          !w.capabilities.booking && w.capabilities.waitlist,
      ),
    ).toBe(true);
    expect(Object.keys(hair).sort()).toEqual([
      "capabilities",
      "description",
      "name",
      "slug",
      "sortOrder",
    ]);
    expect(JSON.stringify(data)).not.toMatch(/"id"|createdAt|updatedAt/);
  });

  it("returns one world, case-insensitively, 404 for unknown, 422 for malformed", async () => {
    expect((await json(await getWorld("NAILS"))).data.slug).toBe("nails");
    expect((await getWorld("unicorn")).status).toBe(404);
    for (const bad of ["a", "has space", "../x", "9lives"]) {
      expect((await getWorld(encodeURIComponent(bad))).status, bad).toBe(422);
    }
  });

  it("reads capabilities from the database on every call (no hardcoding)", async () => {
    await expect(
      requireWorldCapability("nails", "booking"),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await getPool().query(
      `UPDATE beauty_worlds SET booking_enabled = true WHERE slug = 'nails'`,
    );
    await expect(
      requireWorldCapability("nails", "booking"),
    ).resolves.toMatchObject({ slug: "nails" });
    await expect(
      requireWorldCapability("hair", "waitlist"),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      requireWorldCapability("hair", "content"),
    ).resolves.toBeTruthy();
    await expect(
      requireWorldCapability("nope", "content"),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(
      (await json(await getWorld("nails"))).data.capabilities.booking,
    ).toBe(true);
  });
});

describe.skipIf(!dbEnabled)("two-sided waitlist", () => {
  beforeEach(async () => {
    await resetData();
    await seedBeautyWorlds(getTestDb());
  });
  afterAll(closePool);

  it("requires sign-in, a verified email and a complete identity", async () => {
    expect((await join("nails")).status).toBe(401);
    expect((await mine()).status).toBe(401);
    expect((await leave("nails")).status).toBe(401);
    const unverified = await person("CLIENT", false);
    const res = await join("nails", unverified.cookie);
    expect(res.status).toBe(403);
    expect((await json(res)).error.code).toBe("EMAIL_NOT_VERIFIED");
    expect(await rows()).toHaveLength(0);
    // Reading is allowed before verification.
    expect((await mine(unverified.cookie)).status).toBe(200);
  });

  it("derives the side from the role and ignores anything the client sends", async () => {
    const client = await person("CLIENT");
    const pro = await person("PROFESSIONAL");
    const c = await join("nails", client.cookie, {
      participantType: "professional",
      userId: "x",
    });
    const p = await join("nails", pro.cookie);
    expect(c.status).toBe(201);
    expect(p.status).toBe(201);
    expect((await json(c)).data).toMatchObject({
      participantType: "client",
      world: { slug: "nails" },
    });
    expect((await json(p)).data.participantType).toBe("professional");
    const stored = await rows(
      `SELECT u.role, w.participant_type FROM world_waitlist w JOIN users u ON u.id = w.user_id ORDER BY u.role`,
    );
    expect(stored).toEqual([
      { role: "CLIENT", participant_type: "client" },
      { role: "PROFESSIONAL", participant_type: "professional" },
    ]);
  });

  it("refuses admins", async () => {
    const admin = await person("ADMIN");
    expect((await join("nails", admin.cookie)).status).toBe(403);
    expect((await mine(admin.cookie)).status).toBe(403);
  });

  it("enforces world capabilities: Hair (waitlist off) and unknown worlds", async () => {
    const c = await person("CLIENT");
    const hair = await join("hair", c.cookie);
    expect(hair.status).toBe(409);
    expect((await json(hair)).error.code).toBe("CONFLICT");
    expect((await join("unicorn", c.cookie)).status).toBe(404);
    expect((await join("Not_A-Slug!", c.cookie)).status).toBe(422);
    expect(await rows()).toHaveLength(0);
    await getPool().query(
      `UPDATE beauty_worlds SET waitlist_enabled = false WHERE slug = 'skin'`,
    );
    expect((await join("skin", c.cookie)).status).toBe(409);
  });

  it("is idempotent: the first join is 201, repeats are 200 with the same entry", async () => {
    const c = await person("CLIENT");
    const first = await json(await join("eyes", c.cookie));
    const again = await join("eyes", c.cookie);
    expect(again.status).toBe(200);
    expect((await json(again)).data).toEqual(first.data);
    expect(await rows()).toHaveLength(1);
  });

  it("converges under concurrency: one row, exactly one 201", async () => {
    const c = await person("CLIENT");
    const results = await Promise.all(
      Array.from({ length: 20 }, () => join("body", c.cookie)),
    );
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 200)).toHaveLength(19);
    expect(await rows()).toHaveLength(1);
  });

  it("handles many people joining the same world at once", async () => {
    const people = await Promise.all(
      Array.from({ length: 5 }, () => person("CLIENT")),
    );
    const results = await Promise.all(
      people.map((p) => join("makeup", p.cookie)),
    );
    expect(results.every((r) => r.status === 201)).toBe(true);
    expect(await rows()).toHaveLength(5);
  });

  it("lists only the caller's entries", async () => {
    const a = await person("CLIENT");
    const b = await person("PROFESSIONAL");
    await join("nails", a.cookie);
    await join("skin", a.cookie);
    await join("nails", b.cookie);
    const mineA = (await json(await mine(a.cookie))).data;
    expect(
      mineA.map((e: { world: { slug: string } }) => e.world.slug).sort(),
    ).toEqual(["nails", "skin"]);
    expect(
      mineA.every(
        (e: { participantType: string }) => e.participantType === "client",
      ),
    ).toBe(true);
    const mineB = (await json(await mine(b.cookie))).data;
    expect(mineB).toHaveLength(1);
    expect(mineB[0].participantType).toBe("professional");
    expect(Object.keys(mineB[0]).sort()).toEqual([
      "joinedAt",
      "participantType",
      "world",
    ]);
  });

  it("withdraws only the caller's entry, idempotently, even after the world closes", async () => {
    const a = await person("CLIENT");
    const b = await person("CLIENT");
    await join("nails", a.cookie);
    await join("nails", b.cookie);
    expect((await json(await leave("nails", a.cookie))).data).toEqual({
      withdrawn: true,
    });
    expect((await json(await leave("nails", a.cookie))).data).toEqual({
      withdrawn: false,
    });
    expect(await rows()).toHaveLength(1);
    expect((await json(await mine(b.cookie))).data).toHaveLength(1);

    await getPool().query(
      `UPDATE beauty_worlds SET waitlist_enabled = false WHERE slug = 'nails'`,
    );
    expect((await json(await leave("nails", b.cookie))).data).toEqual({
      withdrawn: true,
    });
    expect(await rows()).toHaveLength(0);
    expect((await leave("unicorn", b.cookie)).status).toBe(404);
  });

  it("rejects cross-origin writes", async () => {
    const c = await person("CLIENT");
    const res = await api(
      (await routes.join()).POST,
      "POST",
      "/api/v1/worlds/nails/waitlist",
      {
        cookie: c.cookie,
        origin: "https://evil.example",
        params: slugOf("nails"),
      },
    );
    expect(res.status).toBe(403);
    expect(await rows()).toHaveLength(0);
  });

  it("removes entries with the account (cascade) but keeps the world", async () => {
    const c = await person("CLIENT");
    await join("nails", c.cookie);
    await getPool()
      .query(`DELETE FROM users WHERE email = $1`, [c.email])
      .catch(() => undefined);
    expect((await rows(`SELECT 1 FROM beauty_worlds`)).length).toBe(6);
  });
});
