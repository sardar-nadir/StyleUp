import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { GET as availability } from "@/app/api/v1/glow-id/availability/route";
import { GET as me } from "@/app/api/v1/users/me/route";

import {
  api,
  auth,
  cookieOf,
  json,
  mailbox,
  PASSWORD,
  uniqueEmail,
} from "./app";
import { closePool, dbEnabled, getPool, resetData } from "./helpers";

function check(handle: string) {
  const path = `/api/v1/glow-id/availability?handle=${encodeURIComponent(handle)}`;
  return api(availability, "GET", path, { origin: null });
}

function signUp(email: string, glowId: string, accountType = "CLIENT") {
  return auth("POST", "/sign-up/email", {
    body: {
      name: "GlowID tester",
      email,
      password: PASSWORD,
      accountType,
      glowId,
    },
  });
}

describe.skipIf(!dbEnabled)("selected GlowID registration", () => {
  beforeEach(async () => {
    await resetData();
    mailbox.clear();
  });
  afterAll(closePool);

  it("checks case-insensitively and leaves the handle free until signup", async () => {
    const handle = "new-look";
    expect((await json(await check("@@New-Look"))).data).toEqual({
      glowId: handle,
      available: true,
      suggestions: [],
    });
    expect((await getPool().query("SELECT 1 FROM glow_ids")).rowCount).toBe(0);

    const response = await signUp(uniqueEmail(), "@New-Look");
    expect(response.status).toBe(200);
    const profile = await api(me, "GET", "/api/v1/users/me", {
      cookie: cookieOf(response),
    });
    expect((await json(profile)).data.glowId).toBe(handle);

    const unavailable = await json(await check("NEW-LOOK"));
    expect(unavailable.data).toMatchObject({
      glowId: handle,
      available: false,
    });
    expect(unavailable.data.suggestions).toHaveLength(3);
    expect(
      (await json(await check(unavailable.data.suggestions[0]))).data.available,
    ).toBe(true);
  });

  it("rolls back the losing account in a cross-role, mixed-case race", async () => {
    const emails = [uniqueEmail("client"), uniqueEmail("pro")] as const;
    const responses = await Promise.all([
      signUp(emails[0], "Race_Glow", "CLIENT"),
      signUp(emails[1], "race_glow", "PROFESSIONAL"),
    ]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    const failed = responses.find((response) => response.status === 409)!;
    expect(await json(failed)).toMatchObject({ code: "GLOW_ID_TAKEN" });
    expect(cookieOf(failed)).toBe("");
    const rows = await getPool().query(
      `SELECT u.email, g.glow_id,
         (SELECT count(*)::int FROM accounts WHERE user_id = u.id) AS credentials,
         (SELECT count(*)::int FROM client_profiles WHERE user_id = u.id) +
         (SELECT count(*)::int FROM professional_profiles WHERE user_id = u.id) AS profiles
       FROM users u LEFT JOIN glow_ids g ON g.user_id = u.id
       WHERE u.email = ANY($1)`,
      [emails],
    );
    expect(rows.rows).toEqual([
      {
        email:
          emails[responses.findIndex((response) => response.status === 200)],
        glow_id: "race_glow",
        credentials: 1,
        profiles: 1,
      },
    ]);
    expect(emails.flatMap((email) => mailbox.to(email))).toHaveLength(1);
  });

  it("keeps a Professional's vanity slug distinct when a GlowID contains underscores", async () => {
    const email = uniqueEmail("pro");
    expect((await signUp(email, "studio_arc", "PROFESSIONAL")).status).toBe(
      200,
    );
    const { rows } = await getPool().query(
      `SELECT g.glow_id, p.slug FROM users u JOIN glow_ids g ON g.user_id = u.id
       JOIN professional_profiles p ON p.user_id = u.id WHERE u.email = $1`,
      [email],
    );
    expect(rows[0]).toMatchObject({
      glow_id: "studio_arc",
      slug: expect.stringMatching(/^pro-[a-z0-9]+$/),
    });
  });

  it.each([
    "ab",
    "-prefix",
    "two words",
    "StyleUp",
    "availability",
    "PRO-studio",
    "x".repeat(33),
  ])(
    "rejects invalid or reserved handle %s at both entry points",
    async (handle) => {
      expect((await check(handle)).status).toBe(422);
      const response = await signUp(uniqueEmail(), handle);
      expect(response.status).toBe(400);
      expect(await json(response)).toMatchObject({ code: "INVALID_GLOW_ID" });
      expect((await getPool().query("SELECT 1 FROM users")).rowCount).toBe(0);
    },
  );

  it("rate-limits availability reads independently of the requested handle", async () => {
    for (let index = 0; index < 30; index++) {
      expect((await check(`candidate${index}`)).status).toBe(200);
    }
    const limited = await check("another-handle");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
  });
});
