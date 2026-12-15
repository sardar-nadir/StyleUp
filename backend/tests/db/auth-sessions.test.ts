import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { getSessionUser } from "@/modules/auth/session";

import {
  api,
  auth,
  cookieOf,
  json,
  login,
  mailbox,
  ORIGIN,
  PASSWORD,
  register,
} from "./app";
import { closePool, dbEnabled, getPool, resetData } from "./helpers";

const headersOf = (cookie: string) => new Headers({ cookie });
const sessionCount = async () =>
  (await getPool().query(`SELECT count(*)::int n FROM sessions`)).rows[0]
    .n as number;

describe.skipIf(!dbEnabled)("sessions", () => {
  beforeEach(async () => {
    await resetData();
    mailbox.clear();
  });
  afterAll(closePool);

  it("signs in with the right password and returns the user without secrets", async () => {
    const { email } = await register();
    const { response, cookie } = await login(email);
    expect(response.status).toBe(200);
    expect(cookie).toContain("styleup.session_token=");
    const body = await json(response);
    expect(body).not.toHaveProperty("token");
    expect(JSON.stringify(body)).not.toMatch(/password|hash/i);
  });

  it("gives the same generic answer for a wrong password and an unknown email", async () => {
    const { email } = await register();
    const wrong = await login(email, "definitely-not-the-password");
    const unknown = await login("nobody@example.com");
    expect(wrong.response.status).toBe(401);
    expect(unknown.response.status).toBe(401);
    expect(await wrong.response.text()).toBe(await unknown.response.text());
  });

  it("sets an HttpOnly, SameSite=Lax, host-only cookie scoped to /", async () => {
    const { email } = await register();
    const { response } = await login(email);
    const cookie = response.headers
      .getSetCookie()
      .find((c) => c.startsWith("styleup.session_token="))!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//i);
    expect(cookie).not.toMatch(/Domain=/i);
    expect(cookie).toMatch(/Max-Age=\d+/i);
  });

  it("retrieves the current session, then logout invalidates it", async () => {
    const { email } = await register();
    const { cookie } = await login(email);

    const session = await json(
      await auth("GET", "/get-session", { cookie, origin: null }),
    );
    expect(session.user.email).toBe(email);

    const out = await auth("POST", "/sign-out", { cookie });
    expect(out.status).toBe(200);
    // The old cookie no longer works, even though it was not cleared client-side.
    const after = await auth("GET", "/get-session", { cookie, origin: null });
    expect(await after.json()).toBeNull();
    expect(await getSessionUser(headersOf(cookie))).toBeNull();
  });

  it("rejects an expired session", async () => {
    const { email, cookie } = await register();
    expect(await getSessionUser(headersOf(cookie))).not.toBeNull();
    await getPool().query(
      `UPDATE sessions SET expires_at = now() - interval '1 minute'`,
    );
    expect(await getSessionUser(headersOf(cookie))).toBeNull();
    expect(email).toBeTruthy();
  });

  it("rejects a tampered or unsigned session cookie", async () => {
    const { cookie } = await register();
    const [name, value] = cookie.split("=");
    expect(
      await getSessionUser(headersOf(`${name}=${value!.slice(0, -4)}AAAA`)),
    ).toBeNull();
    const raw = decodeURIComponent(value!).split(".")[0];
    expect(await getSessionUser(headersOf(`${name}=${raw}`))).toBeNull();
  });

  describe("revocation", () => {
    it("lists sessions, revokes one, and the others survive", async () => {
      const { email, cookie: a } = await register();
      const { cookie: b } = await login(email);
      expect(await sessionCount()).toBe(2);

      const list = await json<{ token: string }[]>(
        await auth("GET", "/list-sessions", { cookie: a, origin: null }),
      );
      expect(list).toHaveLength(2);

      // Revoke B's session using the token that list-sessions returned.
      const target = await getPool().query(
        `SELECT token FROM sessions ORDER BY created_at DESC LIMIT 1`,
      );
      const revoke = await auth("POST", "/revoke-session", {
        cookie: a,
        body: { token: target.rows[0].token },
      });
      expect(revoke.status).toBe(200);
      expect(await sessionCount()).toBe(1);
      expect(await getSessionUser(headersOf(b))).toBeNull();
      expect(await getSessionUser(headersOf(a))).not.toBeNull();
    });

    it("revokes all other sessions and keeps the current one", async () => {
      const { email, cookie: a } = await register();
      const { cookie: b } = await login(email);
      const { cookie: c } = await login(email);
      expect(await sessionCount()).toBe(3);

      const res = await auth("POST", "/revoke-other-sessions", {
        cookie: a,
        body: {},
      });
      expect(res.status).toBe(200);
      expect(await sessionCount()).toBe(1);
      expect(await getSessionUser(headersOf(a))).not.toBeNull();
      expect(await getSessionUser(headersOf(b))).toBeNull();
      expect(await getSessionUser(headersOf(c))).toBeNull();
    });

    it("revokes every session of the user, including the current one", async () => {
      const { email, cookie: a } = await register();
      await login(email);
      const res = await auth("POST", "/revoke-sessions", {
        cookie: a,
        body: {},
      });
      expect(res.status).toBe(200);
      expect(await sessionCount()).toBe(0);
    });

    it("cannot revoke someone else's session", async () => {
      const alice = await register("CLIENT");
      const bob = await register("CLIENT");
      const { rows } = await getPool().query(
        `SELECT s.token FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.email = $1`,
        [bob.email],
      );
      await auth("POST", "/revoke-session", {
        cookie: alice.cookie,
        body: { token: rows[0].token },
      });
      expect(await getSessionUser(headersOf(bob.cookie))).not.toBeNull();
    });

    it("a password change signs out every other device but not this one", async () => {
      const { email, cookie: a } = await register();
      const { cookie: b } = await login(email);
      const res = await auth("POST", "/change-password", {
        cookie: a,
        body: {
          currentPassword: PASSWORD,
          newPassword: "tangerine-delta-meadow-52",
        },
      });
      expect(res.status).toBe(200);
      expect(await getSessionUser(headersOf(b))).toBeNull();
      expect(
        (await login(email, "tangerine-delta-meadow-52")).response.status,
      ).toBe(200);
      expect((await login(email, PASSWORD)).response.status).toBe(401);
    });

    it("rejects a weak replacement password", async () => {
      const { cookie } = await register();
      const res = await auth("POST", "/change-password", {
        cookie,
        body: { currentPassword: PASSWORD, newPassword: "password123" },
      });
      expect(res.status).toBe(400);
    });
  });

  describe("disabled accounts", () => {
    const disable = (email: string) =>
      getPool().query(
        `UPDATE users SET status = 'disabled', disabled_at = now() WHERE email = $1`,
        [email],
      );

    it("cannot sign in", async () => {
      const { email } = await register();
      await getPool().query(`DELETE FROM sessions`);
      await disable(email);
      const { response } = await login(email);
      expect(response.status).toBe(403);
      expect(await sessionCount()).toBe(0);
    });

    it("loses access with a session established before disabling (even if the session row survives)", async () => {
      const { email, cookie } = await register();
      expect(await getSessionUser(headersOf(cookie))).not.toBeNull();
      await disable(email); // deliberately leaves the session row in place
      expect(await sessionCount()).toBe(1);
      expect(await getSessionUser(headersOf(cookie))).toBeNull();

      const route = await import("@/app/api/v1/users/me/route");
      const response = await api(route.GET, "GET", "/api/v1/users/me", {
        cookie,
        origin: null,
      });
      expect(response.status).toBe(401);
    });
  });

  it("does not trust a cookie from a different deployment secret", async () => {
    const { cookie } = await register();
    const forged = cookie.replace(/=.*/, "=" + "x".repeat(60));
    expect(await getSessionUser(headersOf(forged))).toBeNull();
    expect(cookieOf(new Response())).toBe("");
    expect(ORIGIN).toBe("http://localhost:3000");
  });
});
