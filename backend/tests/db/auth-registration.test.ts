import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  auth,
  cookieOf,
  json,
  login,
  mailbox,
  PASSWORD,
  register,
  uniqueEmail,
} from "./app";
import { closePool, dbEnabled, getPool, resetData } from "./helpers";

describe.skipIf(!dbEnabled)("registration", () => {
  beforeEach(async () => {
    await resetData();
    mailbox.clear();
  });
  afterAll(closePool);

  it("registers a Client with a GlowID and a client profile", async () => {
    const { email, status, cookie } = await register("CLIENT");
    expect(status).toBe(200);
    expect(cookie).toContain("styleup.session_token=");

    const { rows } = await getPool().query(
      `SELECT u.role, u.status, u.email_verified, g.glow_id,
              (SELECT count(*)::int FROM client_profiles WHERE user_id = u.id) AS clients,
              (SELECT count(*)::int FROM professional_profiles WHERE user_id = u.id) AS pros
       FROM users u LEFT JOIN glow_ids g ON g.user_id = u.id WHERE u.email = $1`,
      [email],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      role: "CLIENT",
      status: "active",
      email_verified: false,
      clients: 1,
      pros: 0,
    });
    expect(rows[0].glow_id).toMatch(/^[a-z0-9]{10}$/);
  });

  it("registers a Professional with a GlowID, slug and an unpublished profile", async () => {
    const { email, status } = await register("PROFESSIONAL");
    expect(status).toBe(200);
    const { rows } = await getPool().query(
      `SELECT u.role, g.glow_id, p.slug, p.is_public, p.timezone, p.display_name
       FROM users u JOIN glow_ids g ON g.user_id = u.id
       JOIN professional_profiles p ON p.user_id = u.id WHERE u.email = $1`,
      [email],
    );
    expect(rows[0]).toMatchObject({
      role: "PROFESSIONAL",
      is_public: false,
      display_name: "Test Person",
    });
    expect(rows[0].slug).toBe(rows[0].glow_id);
    const { rowCount } = await getPool().query(
      `SELECT 1 FROM client_profiles cp JOIN users u ON u.id = cp.user_id WHERE u.email = $1`,
      [email],
    );
    expect(rowCount).toBe(0);
  });

  it("does not echo the session token in the response body", async () => {
    const response = await auth("POST", "/sign-up/email", {
      body: {
        name: "A B",
        email: uniqueEmail(),
        password: PASSWORD,
        accountType: "CLIENT",
      },
    });
    const body = await json(response);
    expect(body).not.toHaveProperty("token");
    expect(JSON.stringify(body)).not.toContain("password");
  });

  it("stores only a hash of the password", async () => {
    const { email } = await register();
    const { rows } = await getPool().query(
      `SELECT a.provider_id, a.password FROM accounts a JOIN users u ON u.id = a.user_id WHERE u.email = $1`,
      [email],
    );
    expect(rows[0].provider_id).toBe("credential");
    expect(rows[0].password).toBeTruthy();
    expect(rows[0].password).not.toContain(PASSWORD);
  });

  it("rejects a duplicate email, including a different letter case", async () => {
    const { email } = await register();
    const again = await register("CLIENT", { email: email.toUpperCase() });
    expect(again.status).toBeGreaterThanOrEqual(400);
    expect(again.status).toBeLessThan(500);
    const { rowCount } = await getPool().query(`SELECT 1 FROM users`);
    expect(rowCount).toBe(1);
  });

  it("normalises the email: sign-in works with any letter case", async () => {
    const { email } = await register("CLIENT", {
      email: "MiXeD.Case@Example.com",
    });
    const { response } = await login("mixed.case@example.com");
    expect(response.status).toBe(200);
    expect(email).toBe("MiXeD.Case@Example.com");
    const { rows } = await getPool().query(`SELECT email FROM users`);
    expect(rows[0].email).toBe("mixed.case@example.com");
  });

  describe("invalid registrations", () => {
    it.each([
      ["missing name", { name: undefined }],
      ["empty name", { name: "   " }],
      ["name with control characters", { name: "Bad\u0000Name" }],
      ["name too long", { name: "x".repeat(101) }],
      ["invalid email", { email: "not-an-email" }],
      ["missing account type", { accountType: undefined }],
      ["unknown account type", { accountType: "SUPERUSER" }],
      ["lowercase account type", { accountType: "client" }],
    ])("rejects %s", async (_label, overrides) => {
      const result = await register("CLIENT", overrides);
      expect(result.status).toBe(400);
      expect((await getPool().query(`SELECT 1 FROM users`)).rowCount).toBe(0);
    });
  });

  describe("privilege escalation", () => {
    it("rejects accountType ADMIN", async () => {
      const result = await register("CLIENT", { accountType: "ADMIN" });
      expect(result.status).toBe(400);
      expect((await getPool().query(`SELECT 1 FROM users`)).rowCount).toBe(0);
    });

    it.each([
      ["role", { role: "ADMIN" }],
      ["status", { status: "disabled" }],
      ["emailVerified", { emailVerified: true }],
      ["id", { id: "00000000-0000-4000-8000-000000000001" }],
      ["image", { image: "https://evil.example/x.png" }],
    ])("rejects the privileged or unknown field %s", async (_name, extra) => {
      const result = await register("CLIENT", extra);
      expect(result.status).toBe(400);
      expect((await getPool().query(`SELECT 1 FROM users`)).rowCount).toBe(0);
    });

    it("never produces an ADMIN through any registration above", async () => {
      await register("PROFESSIONAL", { role: "ADMIN" });
      const { rowCount } = await getPool().query(
        `SELECT 1 FROM users WHERE role = 'ADMIN'`,
      );
      expect(rowCount).toBe(0);
    });
  });

  describe("passwords", () => {
    it.each([
      ["too short", "short-1"],
      ["a common password", "password123"],
      ["a repeated character", "aaaaaaaaaaaa"],
    ])("rejects %s", async (_label, password) => {
      const result = await register("CLIENT", { password });
      expect(result.status).toBe(400);
    });

    it("rejects a password containing the email's local part", async () => {
      const result = await register("CLIENT", {
        email: "marigold@example.com",
        password: "my-marigold-garden-2024",
      });
      expect(result.status).toBe(400);
    });

    it("rejects a password over the maximum length instead of truncating it", async () => {
      const result = await register("CLIENT", { password: "Ab1-".repeat(33) });
      expect(result.status).toBe(400);
    });

    it("accepts a long passphrase and uses all of it (nothing is truncated)", async () => {
      const long = "violet-harbour-lantern-".repeat(5).slice(0, 110);
      const { email, status } = await register("CLIENT", { password: long });
      expect(status).toBe(200);
      expect((await login(email, long)).response.status).toBe(200);
      // A truncated copy (bcrypt's 72-byte limit would accept this) must fail.
      expect((await login(email, long.slice(0, 72))).response.status).toBe(401);
    });

    it("returns a generic error for a weak password (no value echoed)", async () => {
      const response = await auth("POST", "/sign-up/email", {
        body: {
          name: "A B",
          email: uniqueEmail(),
          password: "password123",
          accountType: "CLIENT",
        },
      });
      const text = await response.text();
      expect(text).toContain("WEAK_PASSWORD");
      expect(text).not.toContain("password123");
    });
  });

  it("sends a verification email on sign-up, to the frontend origin's callback", async () => {
    const { email } = await register();
    const messages = mailbox.to(email);
    expect(messages).toHaveLength(1);
    expect(messages[0]?.subject).toMatch(/verify/i);
    const link = mailbox.lastLink(email);
    expect(link).toMatch(
      /^http:\/\/localhost:3000\/api\/auth\/verify-email\?token=/,
    );
    expect(link).toContain("callbackURL=");
    expect(cookieOf(new Response())).toBe("");
  });
});
