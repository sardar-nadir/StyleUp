import { afterAll, beforeEach, describe, expect, it } from "vitest";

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
import { createTestAuth, post, signUpBody } from "./auth-factory";
import { closePool, dbEnabled, getPool, resetData } from "./helpers";

const NEW_PASSWORD = "tangerine-delta-meadow-52";

/** Turns an emailed absolute URL into the path+query our handler helper expects. */
function authPath(link: string): string {
  const url = new URL(link);
  return url.pathname.replace(/^\/api\/auth/, "") + url.search;
}
const tokenOf = (link: string) => new URL(link).searchParams.get("token")!;
const isVerified = async (email: string) =>
  (
    await getPool().query(`SELECT email_verified FROM users WHERE email = $1`, [
      email.toLowerCase(),
    ])
  ).rows[0].email_verified as boolean;

describe.skipIf(!dbEnabled)("email verification", () => {
  beforeEach(async () => {
    await resetData();
    mailbox.clear();
  });
  afterAll(closePool);

  it("verifies the email through the emailed link and signs the user in", async () => {
    const { email } = await register();
    expect(await isVerified(email)).toBe(false);

    const link = mailbox.lastLink(email)!;
    const response = await auth("GET", authPath(link), { origin: null });

    // Better Auth redirects to the validated callbackURL (our own origin).
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toMatch(
      /^http:\/\/localhost:3000\/email-verified/,
    );
    expect(await isVerified(email)).toBe(true);
  });

  it("resends a verification email; an unknown address gets the same response and no email", async () => {
    const { email } = await register();
    mailbox.clear();

    const known = await auth("POST", "/send-verification-email", {
      body: { email },
    });
    const unknown = await auth("POST", "/send-verification-email", {
      body: { email: "nobody@example.com" },
    });
    expect(known.status).toBe(unknown.status);
    expect(await known.text()).toBe(await unknown.text());
    expect(mailbox.to(email)).toHaveLength(1);
    expect(mailbox.to("nobody@example.com")).toHaveLength(0);
  });

  it("rejects an expired verification token and leaves the account unverified", async () => {
    const short = createTestAuth({ tokenTtlSeconds: 1 });
    const email = uniqueEmail();
    expect(
      (await post(short, "/sign-up/email", signUpBody(email))).status,
    ).toBe(200);
    const link = mailbox.lastLink(email)!;

    await new Promise((resolve) => setTimeout(resolve, 2200));
    const response = await short.handler(new Request(link, { method: "GET" }));

    expect(response.status).toBeGreaterThanOrEqual(300);
    expect(response.headers.get("location") ?? "").toMatch(/error=/);
    expect(await isVerified(email)).toBe(false);
  });

  it("rejects a tampered verification token", async () => {
    const { email } = await register();
    const link = mailbox.lastLink(email)!.replace(/token=([^&]+)/, "token=$1x");
    const response = await auth("GET", authPath(link), { origin: null });
    expect(response.headers.get("location") ?? "").toMatch(/error=/);
    expect(await isVerified(email)).toBe(false);
  });

  it("refuses an off-site callbackURL (no open redirect)", async () => {
    const signUp = await auth("POST", "/sign-up/email", {
      body: signUpBody(uniqueEmail(), {
        callbackURL: "https://evil.example/phish",
      }),
    });
    expect(signUp.status).toBe(403);

    const { email } = await register();
    const link = new URL(mailbox.lastLink(email)!);
    link.searchParams.set("callbackURL", "https://evil.example/phish");
    const response = await auth("GET", authPath(link.toString()), {
      origin: null,
    });
    expect(response.status).toBe(403);
    expect(response.headers.get("location") ?? "").not.toContain(
      "evil.example",
    );
    expect(await isVerified(email)).toBe(false);
  });

  it("lets an unverified user sign in and read their account, but blocks sensitive actions", async () => {
    const { email, cookie } = await register("CLIENT");
    expect((await login(email)).response.status).toBe(200);

    const me = await import("@/app/api/v1/users/me/route");
    const clients = await import("@/app/api/v1/clients/me/route");

    expect(
      (await api(me.GET, "GET", "/api/v1/users/me", { cookie, origin: null }))
        .status,
    ).toBe(200);
    expect(
      (
        await api(clients.GET, "GET", "/api/v1/clients/me", {
          cookie,
          origin: null,
        })
      ).status,
    ).toBe(200);

    const blocked = await api(clients.PATCH, "PATCH", "/api/v1/clients/me", {
      cookie,
      body: { bio: "Hello" },
    });
    expect(blocked.status).toBe(403);
    expect((await json(blocked)).error.code).toBe("EMAIL_NOT_VERIFIED");

    await markVerified(email);
    const allowed = await api(clients.PATCH, "PATCH", "/api/v1/clients/me", {
      cookie,
      body: { bio: "Hello" },
    });
    expect(allowed.status).toBe(200);
  });
});

describe.skipIf(!dbEnabled)("password recovery", () => {
  beforeEach(async () => {
    await resetData();
    mailbox.clear();
  });

  const requestReset = (email: string, extra: object = {}) =>
    auth("POST", "/request-password-reset", { body: { email, ...extra } });

  it("answers identically for a known and an unknown address (no enumeration)", async () => {
    const { email } = await register();
    mailbox.clear();
    const known = await requestReset(email);
    const unknown = await requestReset("nobody@example.com");

    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(await known.text()).toBe(await unknown.text());
    // Only the real account is emailed.
    expect(mailbox.to(email)).toHaveLength(1);
    expect(mailbox.to("nobody@example.com")).toHaveLength(0);
  });

  it("emails a link straight to the frontend page; the token completes the reset once", async () => {
    const { email, cookie: oldSession } = await register();
    mailbox.clear();
    await requestReset(email);

    const link = mailbox.lastLink(email)!;
    expect(link.startsWith("http://localhost:3000/reset-password?token=")).toBe(
      true,
    );
    const token = tokenOf(link);

    const unchanged = await auth("POST", "/reset-password", {
      body: { newPassword: PASSWORD, token },
    });
    expect(unchanged.status).toBe(400);
    expect(await json(unchanged)).toMatchObject({
      code: "PASSWORD_UNCHANGED",
      message: "Choose a password that is different from your current one.",
    });
    const { getSessionUser } = await import("@/modules/auth/session");
    expect(
      await getSessionUser(new Headers({ cookie: oldSession })),
    ).not.toBeNull();

    const done = await auth("POST", "/reset-password", {
      body: { newPassword: NEW_PASSWORD, token },
    });
    expect(done.status).toBe(200);

    // New password works, old does not, and every previous session is gone.
    expect((await login(email, NEW_PASSWORD)).response.status).toBe(200);
    expect((await login(email, PASSWORD)).response.status).toBe(401);
    expect(
      await getSessionUser(new Headers({ cookie: oldSession })),
    ).toBeNull();

    // Single use.
    const again = await auth("POST", "/reset-password", {
      body: { newPassword: "another-long-passphrase-77", token },
    });
    expect(again.status).toBe(400);
    expect(
      (await login(email, "another-long-passphrase-77")).response.status,
    ).toBe(401);
  });

  it("rejects an expired reset token", async () => {
    const { email } = await register();
    await requestReset(email);
    const token = tokenOf(mailbox.lastLink(email)!);
    await getPool().query(
      `UPDATE verifications SET expires_at = now() - interval '1 minute' WHERE identifier LIKE 'reset-password:%'`,
    );
    const response = await auth("POST", "/reset-password", {
      body: { newPassword: PASSWORD, token },
    });
    expect(response.status).toBe(400);
    expect(await json(response)).toMatchObject({ code: "INVALID_TOKEN" });
    expect((await login(email, NEW_PASSWORD)).response.status).toBe(401);
  });

  it("rejects an unknown token and a weak new password", async () => {
    const { email } = await register();
    await requestReset(email);
    const token = tokenOf(mailbox.lastLink(email)!);
    expect(
      (
        await auth("POST", "/reset-password", {
          body: { newPassword: NEW_PASSWORD, token: "nope" },
        })
      ).status,
    ).toBe(400);
    const weak = await auth("POST", "/reset-password", {
      body: { newPassword: "password123", token },
    });
    expect(weak.status).toBe(400);
    // The weak attempt did not consume the token.
    expect(
      (
        await auth("POST", "/reset-password", {
          body: { newPassword: NEW_PASSWORD, token },
        })
      ).status,
    ).toBe(200);
  });

  it("never lets the client choose where the emailed link points", async () => {
    const { email } = await register();
    const evil = await requestReset(email, {
      redirectTo: "https://evil.example/steal",
    });
    expect(evil.status).toBe(403);

    mailbox.clear();
    const ok = await requestReset(email, {
      redirectTo: "http://localhost:3000/anywhere",
    });
    expect(ok.status).toBe(200);
    expect(new URL(mailbox.lastLink(email)!).origin).toBe(
      "http://localhost:3000",
    );
    expect(mailbox.lastLink(email)).toContain("/reset-password?token=");
  });
});
