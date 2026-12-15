import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Lets a test force GlowID collisions; otherwise delegates to the real generator.
const forced: string[] = [];
vi.mock("@/modules/glow-id/glow-id.generator", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/modules/glow-id/glow-id.generator")
    >();
  return {
    ...actual,
    generateGlowId: () => forced.shift() ?? actual.generateGlowId(),
  };
});

import { api, json, mailbox, markVerified, uniqueEmail } from "./app";
import { createTestAuth, post, signUpBody } from "./auth-factory";
import {
  closePool,
  dbEnabled,
  failure,
  getPool,
  insertUser,
  resetData,
} from "./helpers";

import { getDb } from "@/infrastructure/db/client";
import { ensureGlowId } from "@/modules/glow-id/glow-id.service";
import { provisionIdentity } from "@/modules/users/users.service";

const count = async (sql: string, params: unknown[] = []) =>
  Number((await getPool().query(sql, params)).rows[0].n);

describe.skipIf(!dbEnabled)("GlowID and identity provisioning", () => {
  beforeEach(async () => {
    await resetData();
    mailbox.clear();
    forced.length = 0;
  });
  afterAll(closePool);

  it("provisions exactly one GlowID and one role profile, and is idempotent", async () => {
    const id = await insertUser("PROFESSIONAL");
    const subject = { id, name: "Pro", role: "PROFESSIONAL" };
    const first = await provisionIdentity(subject);
    const second = await provisionIdentity(subject);
    expect(second).toEqual(first);
    expect(
      await count(`SELECT count(*) n FROM glow_ids WHERE user_id = $1`, [id]),
    ).toBe(1);
    expect(
      await count(
        `SELECT count(*) n FROM professional_profiles WHERE user_id = $1`,
        [id],
      ),
    ).toBe(1);
    expect(await count(`SELECT count(*) n FROM client_profiles`)).toBe(0);
  });

  it("gives ADMIN no public identity", async () => {
    const id = await insertUser("ADMIN");
    expect(
      await provisionIdentity({ id, name: "Admin", role: "ADMIN" }),
    ).toBeNull();
    expect(await count(`SELECT count(*) n FROM glow_ids`)).toBe(0);
  });

  it("converges when the same user is provisioned concurrently", async () => {
    const id = await insertUser("CLIENT");
    const results = await Promise.all(
      Array.from({ length: 12 }, () =>
        provisionIdentity({ id, name: "Racer", role: "CLIENT" }),
      ),
    );
    expect(new Set(results.map((r) => r?.glowId)).size).toBe(1);
    expect(
      await count(`SELECT count(*) n FROM glow_ids WHERE user_id = $1`, [id]),
    ).toBe(1);
    expect(
      await count(`SELECT count(*) n FROM client_profiles WHERE user_id = $1`, [
        id,
      ]),
    ).toBe(1);
  });

  it("gives many users distinct GlowIDs under concurrency", async () => {
    const ids = await Promise.all(
      Array.from({ length: 20 }, () => insertUser("CLIENT")),
    );
    const results = await Promise.all(
      ids.map((id) => provisionIdentity({ id, name: "U", role: "CLIENT" })),
    );
    expect(new Set(results.map((r) => r?.glowId)).size).toBe(20);
  });

  it("retries with a fresh value when the generated GlowID is already taken", async () => {
    const a = await insertUser("CLIENT");
    const b = await insertUser("CLIENT");
    forced.push("takenvalue1");
    expect(
      (await provisionIdentity({ id: a, name: "A", role: "CLIENT" }))?.glowId,
    ).toBe("takenvalue1");
    // b's first two candidates collide; the third is free.
    forced.push("takenvalue1", "takenvalue1", "freevalue22");
    const result = await provisionIdentity({
      id: b,
      name: "B",
      role: "CLIENT",
    });
    expect(result?.glowId).toBe("freevalue22");
  });

  it("fails cleanly (no GlowID, no half identity) if no free value is found", async () => {
    const a = await insertUser("CLIENT");
    const b = await insertUser("CLIENT");
    forced.push("takenvalue1");
    await provisionIdentity({ id: a, name: "A", role: "CLIENT" });
    forced.push(...Array(8).fill("takenvalue1"));
    await expect(
      provisionIdentity({ id: b, name: "B", role: "CLIENT" }),
    ).rejects.toThrow();
    expect(
      await count(`SELECT count(*) n FROM glow_ids WHERE user_id = $1`, [b]),
    ).toBe(0);
  });

  it("rolls the GlowID back when the profile insert fails (no orphan)", async () => {
    const id = await insertUser("CLIENT");
    await getPool().query(`
      CREATE FUNCTION test_block_client_profiles() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'simulated failure'; END $$;
      CREATE TRIGGER test_block BEFORE INSERT ON client_profiles
        FOR EACH ROW EXECUTE FUNCTION test_block_client_profiles();`);
    try {
      await expect(
        provisionIdentity({ id, name: "X", role: "CLIENT" }),
      ).rejects.toThrow();
    } finally {
      await getPool().query(`
        DROP TRIGGER test_block ON client_profiles;
        DROP FUNCTION test_block_client_profiles();`);
    }
    expect(
      await count(`SELECT count(*) n FROM glow_ids WHERE user_id = $1`, [id]),
    ).toBe(0);
    // And a later provisioning succeeds.
    expect(
      await provisionIdentity({ id, name: "X", role: "CLIENT" }),
    ).not.toBeNull();
  });

  it("makes a GlowID immutable and undeletable at the database level", async () => {
    const id = await insertUser("CLIENT");
    const glowId = await ensureGlowId(getDb(), id);
    expect(
      (
        await failure(
          `UPDATE glow_ids SET glow_id = 'changed1234' WHERE user_id = $1`,
          [id],
        )
      )?.kind,
    ).toBeTruthy();
    expect(
      (
        await failure(`UPDATE glow_ids SET user_id = $1 WHERE glow_id = $2`, [
          await insertUser("CLIENT"),
          glowId,
        ])
      )?.kind,
    ).toBeTruthy();
    expect(await ensureGlowId(getDb(), id)).toBe(glowId);
  });

  it("still signs the user up when provisioning fails, then repairs on first use", async () => {
    const broken = createTestAuth({
      services: {
        provisionIdentity: async () => {
          throw new Error("simulated provisioning outage");
        },
      },
    });
    const email = uniqueEmail("repair");
    const signUp = await post(
      broken,
      "/sign-up/email",
      signUpBody(email, { accountType: "PROFESSIONAL" }),
    );
    expect(signUp.status).toBe(200);
    expect(await count(`SELECT count(*) n FROM glow_ids`)).toBe(0);
    const cookie = signUp.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");

    await markVerified(email);
    const route = await import("@/app/api/v1/users/me/route");
    const me = await json(
      await api(route.GET, "GET", "/api/v1/users/me", { cookie, origin: null }),
    );
    expect(me.data.role).toBe("PROFESSIONAL");
    expect(me.data.glowId).toMatch(/^[a-z0-9]{10}$/);
    expect(me.data.onboarding.accountTypeRequired).toBe(false);
    expect(await count(`SELECT count(*) n FROM professional_profiles`)).toBe(1);

    // The repair is itself idempotent.
    const again = await json(
      await api(route.GET, "GET", "/api/v1/users/me", { cookie, origin: null }),
    );
    expect(again.data.glowId).toBe(me.data.glowId);
    expect(await count(`SELECT count(*) n FROM glow_ids`)).toBe(1);
  });
});
