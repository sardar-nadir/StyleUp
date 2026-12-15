import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  createDatabaseRateLimiter,
  pruneStaleRateLimits,
} from "@/server/http/db-rate-limit";

import {
  api,
  auth,
  json,
  login,
  mailbox,
  markVerified,
  PASSWORD,
  register,
  uniqueEmail,
} from "./app";
import { createTestAuth, post } from "./auth-factory";
import { closePool, dbEnabled, getPool, resetData } from "./helpers";

const rows = async (sql: string, params: unknown[] = []) =>
  (await getPool().query(sql, params)).rows;

describe.skipIf(!dbEnabled)(
  "authentication rate limiting (shared, database-backed)",
  () => {
    beforeEach(async () => {
      await resetData();
      mailbox.clear();
    });
    afterAll(closePool);

    const wrongLogin = (ip: string, email = "victim@example.com") =>
      login(email, "wrong-password-value", ip).then((r) => r.response);

    it("returns 429 with Retry-After once the sign-in budget is spent", async () => {
      const statuses: number[] = [];
      let last!: Response;
      for (let i = 0; i < 11; i += 1) {
        last = await wrongLogin("203.0.113.10");
        statuses.push(last.status);
      }
      expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
      expect(statuses[10]).toBe(429);
      expect(Number(last.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
      expect(Number(last.headers.get("retry-after"))).toBeLessThanOrEqual(60);
    });

    it("keeps its counters in PostgreSQL, not process memory", async () => {
      await wrongLogin("203.0.113.11");
      const found = await rows(
        `SELECT key, count FROM rate_limits WHERE key LIKE $1`,
        ["203.0.113.11|%"],
      );
      expect(found).toHaveLength(1);
      expect(found[0].key).toBe("203.0.113.11|/sign-in/email");
      expect(found[0].count).toBe(1);
    });

    it("counts exactly under concurrency: 40 parallel attempts, 10 allowed", async () => {
      const responses = await Promise.all(
        Array.from({ length: 40 }, () => wrongLogin("203.0.113.12")),
      );
      const throttled = responses.filter((r) => r.status === 429).length;
      expect(responses.length - throttled).toBe(10);
      expect(throttled).toBe(30);
    });

    it("shares the budget between instances (a second Better Auth instance sees the first's count)", async () => {
      const other = createTestAuth();
      for (let i = 0; i < 10; i += 1) await wrongLogin("203.0.113.13");
      const res = await post(
        other,
        "/sign-in/email",
        { email: "v@example.com", password: "x".repeat(12) },
        "",
        "203.0.113.13",
      );
      expect(res.status).toBe(429);
    });

    it("does not let an attacker lock a victim out: other addresses still sign in", async () => {
      const { email } = await register();
      for (let i = 0; i < 12; i += 1) await wrongLogin("198.51.100.7", email);
      expect((await wrongLogin("198.51.100.7", email)).status).toBe(429);

      const legit = await login(email, PASSWORD, "192.0.2.44");
      expect(legit.response.status).toBe(200);
    });

    it("ignores caller forwarding headers and enforces the shared fallback budget", async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 14; i += 1) {
        const r = await auth("POST", "/sign-in/email", {
          body: {
            email: "victim@example.com",
            password: "wrong-password-value",
          },
          headers: {
            "x-forwarded-for":
              i % 2 ? `192.0.2.${i}` : `192.0.2.${i}, 203.0.113.10`,
            "x-styleup-rate-ip": `192.0.2.${i}`,
          },
        });
        statuses.push(r.status);
      }
      expect(statuses.filter((s) => s === 429).length).toBeGreaterThanOrEqual(
        4,
      );
    });

    it("limits registrations per address", async () => {
      const codes: number[] = [];
      for (let i = 0; i < 7; i += 1) {
        const r = await auth("POST", "/sign-up/email", {
          ip: "203.0.113.20",
          body: {
            name: "A B",
            email: uniqueEmail(),
            password: PASSWORD,
            accountType: "CLIENT",
          },
        });
        codes.push(r.status);
      }
      expect(codes.slice(0, 5).every((c) => c === 200)).toBe(true);
      expect(codes.slice(5).every((c) => c === 429)).toBe(true);
    });

    it("limits password-reset requests, and the limit reveals nothing about the address", async () => {
      const { email } = await register();
      const known: number[] = [];
      const unknown: number[] = [];
      for (let i = 0; i < 6; i += 1) {
        known.push(
          (
            await auth("POST", "/request-password-reset", {
              ip: "203.0.113.30",
              body: { email },
            })
          ).status,
        );
        unknown.push(
          (
            await auth("POST", "/request-password-reset", {
              ip: "203.0.113.31",
              body: { email: `ghost${i}@example.com` },
            })
          ).status,
        );
      }
      expect(known).toEqual(unknown);
      expect(known.slice(0, 5).every((c) => c === 200)).toBe(true);
      expect(known[5]).toBe(429);
    });

    it("limits verification email resends", async () => {
      const { email } = await register();
      const codes: number[] = [];
      for (let i = 0; i < 6; i += 1) {
        codes.push(
          (
            await auth("POST", "/send-verification-email", {
              ip: "203.0.113.40",
              body: { email },
            })
          ).status,
        );
      }
      expect(codes[5]).toBe(429);
    });

    it("honours a configured scale", async () => {
      const strict = createTestAuth({ rateLimitScale: 0.2 }); // sign-in max 10 -> 2
      const codes: number[] = [];
      for (let i = 0; i < 4; i += 1) {
        codes.push(
          (
            await post(
              strict,
              "/sign-in/email",
              { email: "v@example.com", password: "x".repeat(12) },
              "",
              "203.0.113.50",
            )
          ).status,
        );
      }
      expect(codes).toEqual([401, 401, 429, 429]);
    });
  },
);

describe.skipIf(!dbEnabled)("application rate limiter", () => {
  beforeEach(resetData);
  afterAll(closePool);

  it("allows exactly `limit` requests under 60 concurrent callers", async () => {
    const limiter = createDatabaseRateLimiter({
      scope: "t1",
      limit: 10,
      windowSeconds: 30,
    });
    const results = await Promise.all(
      Array.from({ length: 60 }, () => limiter.consume("user-1")),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(10);
    const denied = results.find((r) => !r.allowed)!;
    expect(denied.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(denied.retryAfterSeconds).toBeLessThanOrEqual(30);
  });

  it("keeps identities and scopes independent", async () => {
    const a = createDatabaseRateLimiter({
      scope: "a",
      limit: 1,
      windowSeconds: 30,
    });
    const b = createDatabaseRateLimiter({
      scope: "b",
      limit: 1,
      windowSeconds: 30,
    });
    expect((await a.consume("x")).allowed).toBe(true);
    expect((await a.consume("x")).allowed).toBe(false);
    expect((await a.consume("y")).allowed).toBe(true);
    expect((await b.consume("x")).allowed).toBe(true);
  });

  it("opens a new window after the old one expires", async () => {
    const limiter = createDatabaseRateLimiter({
      scope: "w",
      limit: 1,
      windowSeconds: 1,
    });
    expect((await limiter.consume("u")).allowed).toBe(true);
    expect((await limiter.consume("u")).allowed).toBe(false);
    await new Promise((r) => setTimeout(r, 1100));
    expect((await limiter.consume("u")).allowed).toBe(true);
  });

  it("prunes bounded stale auth and app rows safely across workers", async () => {
    const now = Date.now();
    await getPool().query(
      `INSERT INTO rate_limits (key, count, last_request) VALUES
        ('app:old:1', 1, $1), ('app:new:1', 1, $2),
        ('192.0.2.12|/sign-in/email', 1, $1), ('192.0.2.13|/send-verification-email', 1, $3)`,
      [now - 2 * 86_400_000, now, now - 30 * 60_000],
    );
    expect(
      await Promise.all([
        pruneStaleRateLimits(1, now),
        pruneStaleRateLimits(1, now),
      ]),
    ).toEqual([1, 1]);
    expect(await pruneStaleRateLimits(1, now)).toBe(0);
    const keys = (await rows("SELECT key FROM rate_limits ORDER BY key")).map(
      (row) => row.key,
    );
    expect(keys).toEqual(["192.0.2.13|/send-verification-email", "app:new:1"]);
  });
});

describe.skipIf(!dbEnabled)("CSRF, origin and CORS", () => {
  beforeEach(async () => {
    await resetData();
    mailbox.clear();
  });

  it("rejects a cookie-authenticated Better Auth request from another origin", async () => {
    const { email, cookie } = await register();
    const res = await auth("POST", "/change-password", {
      cookie,
      origin: "https://evil.example",
      body: {
        currentPassword: PASSWORD,
        newPassword: "tangerine-delta-meadow-52",
      },
    });
    expect(res.status).toBe(403);
    expect((await login(email, PASSWORD)).response.status).toBe(200);
  });

  it("rejects a cross-site top-level navigation to a sign-in endpoint", async () => {
    const { email } = await register();
    const res = await auth("POST", "/sign-in/email", {
      origin: "https://evil.example",
      headers: {
        "sec-fetch-site": "cross-site",
        "sec-fetch-mode": "navigate",
        "sec-fetch-dest": "document",
      },
      body: { email, password: PASSWORD },
    });
    expect(res.status).toBe(403);
    expect(res.headers.getSetCookie()).toHaveLength(0);
  });

  it("rejects a v1 write from another origin and leaves the data unchanged", async () => {
    const { email, cookie } = await register("CLIENT");
    await markVerified(email);
    const route = await import("@/app/api/v1/clients/me/route");

    const evil = await api(route.PATCH, "PATCH", "/api/v1/clients/me", {
      cookie,
      origin: "https://evil.example",
      body: { bio: "pwned" },
    });
    expect(evil.status).toBe(403);

    const noOrigin = await api(route.PATCH, "PATCH", "/api/v1/clients/me", {
      cookie,
      origin: null,
      body: { bio: "pwned" },
    });
    expect(noOrigin.status).toBe(403);

    const crossSite = await api(route.PATCH, "PATCH", "/api/v1/clients/me", {
      cookie,
      origin: null,
      headers: { "sec-fetch-site": "cross-site" },
      body: { bio: "pwned" },
    });
    expect(crossSite.status).toBe(403);

    const mine = await json(
      await api(route.GET, "GET", "/api/v1/clients/me", {
        cookie,
        origin: null,
      }),
    );
    expect(mine.data.bio).toBeNull();

    const ok = await api(route.PATCH, "PATCH", "/api/v1/clients/me", {
      cookie,
      body: { bio: "hi" },
    });
    expect(ok.status).toBe(200);
  });

  it("emits no CORS headers, so no cross-origin page can read responses", async () => {
    const { cookie } = await register();
    const me = await import("@/app/api/v1/users/me/route");
    const responses = [
      await auth("GET", "/get-session", {
        cookie,
        origin: "https://evil.example",
      }),
      await api(me.GET, "GET", "/api/v1/users/me", {
        cookie,
        origin: "https://evil.example",
      }),
    ];
    for (const response of responses) {
      const names = [...response.headers.keys()].filter((h) =>
        h.startsWith("access-control-"),
      );
      expect(names).toEqual([]);
    }
  });

  it("marks every response uncacheable and carries a request id", async () => {
    const { cookie } = await register();
    const me = await import("@/app/api/v1/users/me/route");
    const responses = [
      await auth("GET", "/get-session", { cookie, origin: null }),
      await api(me.GET, "GET", "/api/v1/users/me", { cookie, origin: null }),
      await api(me.GET, "GET", "/api/v1/users/me", { origin: null }), // 401
    ];
    for (const response of responses) {
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(response.headers.get("x-request-id")).toBeTruthy();
    }
  });

  it("rejects an oversized authentication body before parsing it", async () => {
    const response = await auth("POST", "/sign-in/email", {
      body: { email: "a@example.com", password: "x".repeat(200_000) },
    });
    expect(response.status).toBe(413);
    expect((await json(response)).error.code).toBe("PAYLOAD_TOO_LARGE");
  });
});
