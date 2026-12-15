import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  api,
  auth,
  cookieOf,
  json,
  mailbox,
  PASSWORD,
  register,
  uniqueEmail,
} from "./app";
import { createTestAuth, post } from "./auth-factory";
import { closePool, dbEnabled, getPool, resetData } from "./helpers";

/** A Google that vouches for whatever `profile` says; nothing leaves the process. */
function fakeGoogle(profile: {
  id: string;
  email: string;
  name?: string;
  emailVerified: boolean;
}) {
  return createTestAuth({
    google: {
      clientId: "test-google-client",
      clientSecret: "test-google-secret",
      verifyIdToken: async () => true,
      getUserInfo: async () =>
        ({
          user: {
            email: profile.email,
            name: profile.name ?? "Google Person",
            emailVerified: profile.emailVerified,
            image: undefined,
          },
          // The stable Google subject, from which Better Auth derives the account key.
          data: { sub: profile.id, email: profile.email },
        }) as never,
    },
  });
}

const googleSignIn = (instance: ReturnType<typeof createTestAuth>) =>
  post(instance, "/sign-in/social", {
    provider: "google",
    idToken: { token: "fake-id-token" },
  });

const loadRoutes = async () => ({
  me: await import("@/app/api/v1/users/me/route"),
  onboarding: await import("@/app/api/v1/users/me/onboarding/route"),
  client: await import("@/app/api/v1/clients/me/route"),
  pro: await import("@/app/api/v1/professionals/me/route"),
});

const userRow = async (email: string) =>
  (
    await getPool().query(
      `SELECT id, role, status, email_verified FROM users WHERE email = $1`,
      [email],
    )
  ).rows[0];
const count = async (sql: string, params: unknown[] = []) =>
  Number((await getPool().query(sql, params)).rows[0].n);

describe.skipIf(!dbEnabled)("Google sign-in (simulated provider)", () => {
  beforeEach(async () => {
    await resetData();
    mailbox.clear();
  });
  afterAll(closePool);

  it("is unavailable when Google is not configured", async () => {
    const response = await auth("POST", "/sign-in/social", {
      body: { provider: "google", callbackURL: "/" },
    });
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    expect(response.headers.get("location")).toBeNull();
  });

  it("creates a new Google user as CLIENT with no identity and no Client/Professional access", async () => {
    const email = uniqueEmail("google");
    const response = await googleSignIn(
      fakeGoogle({ id: "g-100", email, emailVerified: true }),
    );
    expect(response.status).toBe(200);
    const cookie = cookieOf(response);
    expect(cookie).toContain("styleup.session_token");

    const row = await userRow(email);
    expect(row).toMatchObject({
      role: "CLIENT",
      status: "active",
      email_verified: true,
    });
    expect(await count(`SELECT count(*) n FROM glow_ids`)).toBe(0);
    expect(await count(`SELECT count(*) n FROM client_profiles`)).toBe(0);

    const r = await loadRoutes();
    const me = await json(
      await api(r.me.GET, "GET", "/api/v1/users/me", { cookie, origin: null }),
    );
    expect(me.data).toMatchObject({
      role: "CLIENT",
      glowId: null,
      shareUrl: null,
    });
    expect(me.data.onboarding.accountTypeRequired).toBe(true);
    // Provisioning must not have been triggered by reading it.
    expect(await count(`SELECT count(*) n FROM glow_ids`)).toBe(0);

    const client = await api(r.client.GET, "GET", "/api/v1/clients/me", {
      cookie,
      origin: null,
    });
    expect(client.status).toBe(403);
    expect((await json(client)).error.code).toBe("ONBOARDING_REQUIRED");
    expect(
      (
        await api(r.client.PATCH, "PATCH", "/api/v1/clients/me", {
          cookie,
          body: { bio: "x" },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await api(r.pro.GET, "GET", "/api/v1/professionals/me", {
          cookie,
          origin: null,
        })
      ).status,
    ).toBe(403);
  });

  it("completes onboarding once, as a Professional, and creates the identity", async () => {
    const email = uniqueEmail("google");
    const cookie = cookieOf(
      await googleSignIn(
        fakeGoogle({ id: "g-101", email, emailVerified: true }),
      ),
    );
    const r = await loadRoutes();

    const done = await api(
      r.onboarding.POST,
      "POST",
      "/api/v1/users/me/onboarding",
      {
        cookie,
        body: { accountType: "PROFESSIONAL" },
      },
    );
    expect(done.status).toBe(200);
    const body = await json(done);
    expect(body.data).toMatchObject({ role: "PROFESSIONAL" });
    expect(body.data.glowId).toMatch(/^[a-z0-9]{10}$/);
    expect(body.data.onboarding.accountTypeRequired).toBe(false);
    expect(await count(`SELECT count(*) n FROM professional_profiles`)).toBe(1);
    expect(
      await count(
        `SELECT count(*) n FROM audit_logs WHERE action = 'account.onboarded'`,
      ),
    ).toBe(1);
    expect(
      (
        await api(r.pro.GET, "GET", "/api/v1/professionals/me", {
          cookie,
          origin: null,
        })
      ).status,
    ).toBe(200);

    // A second attempt — even for another type — cannot change anything.
    for (const accountType of ["PROFESSIONAL", "CLIENT"]) {
      const again = await api(
        r.onboarding.POST,
        "POST",
        "/api/v1/users/me/onboarding",
        { cookie, body: { accountType } },
      );
      expect(again.status).toBe(409);
      expect((await json(again)).error.code).toBe("ALREADY_ONBOARDED");
    }
    expect((await userRow(email)).role).toBe("PROFESSIONAL");
    expect(await count(`SELECT count(*) n FROM client_profiles`)).toBe(0);
  });

  it("rejects ADMIN and anything else as an onboarding choice", async () => {
    const email = uniqueEmail("google");
    const cookie = cookieOf(
      await googleSignIn(
        fakeGoogle({ id: "g-102", email, emailVerified: true }),
      ),
    );
    const r = await loadRoutes();
    for (const body of [
      { accountType: "ADMIN" },
      { accountType: "admin" },
      { accountType: "CLIENT", role: "ADMIN" },
      {},
    ]) {
      const res = await api(
        r.onboarding.POST,
        "POST",
        "/api/v1/users/me/onboarding",
        { cookie, body },
      );
      expect(res.status, JSON.stringify(body)).toBe(422);
    }
    const row = await userRow(email);
    expect(row.role).toBe("CLIENT");
    expect(await count(`SELECT count(*) n FROM glow_ids`)).toBe(0);
  });

  it("lets exactly one of two concurrent onboardings win", async () => {
    const email = uniqueEmail("google");
    const cookie = cookieOf(
      await googleSignIn(
        fakeGoogle({ id: "g-103", email, emailVerified: true }),
      ),
    );
    const r = await loadRoutes();
    const results = await Promise.all(
      (["CLIENT", "PROFESSIONAL", "CLIENT", "PROFESSIONAL"] as const).map(
        (accountType) =>
          api(r.onboarding.POST, "POST", "/api/v1/users/me/onboarding", {
            cookie,
            body: { accountType },
          }),
      ),
    );
    const statuses = results.map((x) => x.status).sort();
    expect(statuses).toEqual([200, 409, 409, 409]);
    expect(await count(`SELECT count(*) n FROM glow_ids`)).toBe(1);
    expect(
      (await count(`SELECT count(*) n FROM client_profiles`)) +
        (await count(`SELECT count(*) n FROM professional_profiles`)),
    ).toBe(1);
  });

  it("does not link Google to an existing password account, whatever Google claims", async () => {
    const { email } = await register("PROFESSIONAL");
    const before = await userRow(email);
    const response = await googleSignIn(
      fakeGoogle({ id: "g-200", email, emailVerified: true }),
    );

    expect(response.status).toBe(401);
    expect((await json(response.clone())).code).toBe("OAUTH_LINK_ERROR");
    expect(cookieOf(response)).not.toContain("session_token");
    expect(
      await count(
        `SELECT count(*) n FROM accounts WHERE provider_id = 'google'`,
      ),
    ).toBe(0);
    expect(
      await count(`SELECT count(*) n FROM users WHERE email = $1`, [email]),
    ).toBe(1);
    expect(await userRow(email)).toEqual(before);
    expect(
      await count(`SELECT count(*) n FROM sessions WHERE user_id = $1`, [
        before.id,
      ]),
    ).toBe(1); // only the sign-up session
  });

  it("does not let a Google account take over a verified password account either", async () => {
    const { email } = await register("CLIENT");
    await getPool().query(
      `UPDATE users SET email_verified = true WHERE email = $1`,
      [email],
    );
    const response = await googleSignIn(
      fakeGoogle({ id: "g-201", email, emailVerified: true }),
    );
    expect(response.status).not.toBe(200);
    expect(
      await count(
        `SELECT count(*) n FROM accounts WHERE provider_id = 'google'`,
      ),
    ).toBe(0);
  });

  it("records the email verification state Google reports, never assuming verified", async () => {
    const email = uniqueEmail("google");
    const response = await googleSignIn(
      fakeGoogle({ id: "g-300", email, emailVerified: false }),
    );
    expect(response.status).toBe(200);
    expect((await userRow(email)).email_verified).toBe(false);
  });

  it("signs a returning Google user into the same account", async () => {
    const email = uniqueEmail("google");
    const instance = fakeGoogle({ id: "g-400", email, emailVerified: true });
    await googleSignIn(instance);
    const again = await googleSignIn(instance);
    expect(again.status).toBe(200);
    expect(
      await count(`SELECT count(*) n FROM users WHERE email = $1`, [email]),
    ).toBe(1);
    expect(
      await count(
        `SELECT count(*) n FROM accounts WHERE provider_id = 'google'`,
      ),
    ).toBe(1);
  });

  it("refuses to create a session for a disabled Google user", async () => {
    const email = uniqueEmail("google");
    const instance = fakeGoogle({ id: "g-500", email, emailVerified: true });
    await googleSignIn(instance);
    await getPool().query(
      `UPDATE users SET status = 'disabled', disabled_at = now() WHERE email = $1`,
      [email],
    );
    const response = await googleSignIn(instance);
    expect(response.status).not.toBe(200);
    expect(cookieOf(response)).not.toContain("session_token");
  });

  it("rejects an off-site redirect target for social sign-in", async () => {
    const response = await googleSignIn(
      fakeGoogle({
        id: "g-600",
        email: uniqueEmail("google"),
        emailVerified: true,
      }),
    );
    expect(response.status).toBe(200);
    const evil = await post(
      fakeGoogle({
        id: "g-601",
        email: uniqueEmail("google"),
        emailVerified: true,
      }),
      "/sign-in/social",
      { provider: "google", callbackURL: "https://evil.example/steal" },
    );
    expect(evil.status).toBe(403);
    void PASSWORD;
  });
});
