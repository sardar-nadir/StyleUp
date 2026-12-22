/**
 * Runs the real auth options against Better Auth's in-memory adapter. Email and
 * password is enabled here only, to exercise the public sign-up and update paths.
 */
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { describe, expect, it } from "vitest";

import { createAuthOptions } from "@/modules/auth/auth";
import type { AuthServices } from "@/modules/auth/auth-services";

const baseURL = "http://localhost:3000";

const fakeServices = (
  isActive: (userId: string) => Promise<boolean>,
): AuthServices => ({
  isActive,
  sendEmail: async () => {},
  provisionIdentity: async () => undefined,
  claimRegistration: async () => true,
  audit: async () => {},
  log: () => {},
});

function setup({
  isProduction = false,
  isActive = async () => true,
}: {
  isProduction?: boolean;
  isActive?: (userId: string) => Promise<boolean>;
} = {}) {
  const db: Record<string, Record<string, unknown>[]> = {
    user: [],
    session: [],
    account: [],
    verification: [],
    rateLimit: [],
  };
  const auth = betterAuth({
    ...createAuthOptions({
      baseURL,
      secret: "test-only-secret-".padEnd(32, "x"),
      database: memoryAdapter(db),
      isProduction,
      services: fakeServices(isActive),
    }),
  });

  const post = (path: string, body: object, cookie = "") =>
    auth.handler(
      new Request(`${baseURL}/api/auth${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: baseURL,
          cookie,
        },
        body: JSON.stringify(body),
      }),
    );

  const signUp = (extra: object = {}) =>
    post("/sign-up/email", {
      name: "Test User",
      email: "test@example.com",
      password: "orbit-lantern-quartz-91",
      accountType: "CLIENT",
      ...extra,
    });

  return { auth, db, post, signUp };
}

const sessionCookie = (response: Response) =>
  response.headers.getSetCookie()[0]?.split(";")[0] ?? "";

describe("role assignment", () => {
  it("defaults new users to CLIENT", async () => {
    const { db, signUp } = setup();

    expect((await signUp()).status).toBe(200);
    expect(db.user?.[0]?.role).toBe("CLIENT");
  });

  it("never lets sign-up create an admin", async () => {
    const { db, signUp } = setup();

    await signUp({ role: "ADMIN" });

    expect(db.user?.some((user) => user.role === "ADMIN")).toBe(false);
  });

  it("rejects a role change through profile update", async () => {
    const { db, post, signUp } = setup();
    const cookie = sessionCookie(await signUp());

    const response = await post("/update-user", { role: "ADMIN" }, cookie);

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(db.user?.[0]?.role).toBe("CLIENT");
  });

  it("blocks ADMIN writes inside Better Auth itself", async () => {
    const { auth, db, signUp } = setup();
    await signUp();
    const { internalAdapter } = await auth.$context;

    await expect(
      internalAdapter.updateUser(String(db.user?.[0]?.id), { role: "ADMIN" }),
    ).rejects.toThrow("Role cannot be assigned");
    expect(db.user?.[0]?.role).toBe("CLIENT");
  });
});

describe("session cookie", () => {
  it("is HttpOnly and SameSite=Lax", async () => {
    const response = await setup().signUp();
    const cookie = response.headers.getSetCookie()[0] ?? "";

    expect(cookie).toMatch(/^styleup\.session_token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it("is Secure in production", async () => {
    const response = await setup({ isProduction: true }).signUp();
    const cookie = response.headers.getSetCookie()[0] ?? "";

    expect(cookie).toMatch(/^__Secure-styleup\./);
    expect(cookie).toMatch(/;\s*Secure/i);
  });
});

describe("account lifecycle", () => {
  it("creates users as active", async () => {
    const { db, signUp } = setup();

    await signUp();

    expect(db.user?.[0]?.status).toBe("active");
  });

  it("refuses to start a session for a disabled account", async () => {
    const { db, signUp } = setup({ isActive: async () => false });

    const response = await signUp();

    expect(response.status).toBe(403);
    expect(db.session).toHaveLength(0);
  });

  it("does not let users change their own status", async () => {
    const { db, post, signUp } = setup();
    const cookie = sessionCookie(await signUp());

    await post("/update-user", { status: "disabled" }, cookie);

    expect(db.user?.[0]?.status).toBe("active");
  });
});

describe("origin checks", () => {
  // Better Auth enforces Origin on requests that carry cookies, which is the
  // CSRF-relevant case: a hostile page riding a victim's session.
  it("rejects a session-authenticated request from an untrusted origin", async () => {
    const { auth, db, signUp } = setup();
    const cookie = sessionCookie(await signUp());

    const response = await auth.handler(
      new Request(`${baseURL}/api/auth/update-user`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://evil.example",
          cookie,
        },
        body: JSON.stringify({ name: "Hijacked" }),
      }),
    );

    expect(response.status).toBe(403);
    expect(db.user?.[0]?.name).toBe("Test User");
  });

  it("accepts the same request from the trusted origin", async () => {
    const { post, db, signUp } = setup();
    const cookie = sessionCookie(await signUp());

    const response = await post("/update-user", { name: "Renamed" }, cookie);

    expect(response.status).toBe(200);
    expect(db.user?.[0]?.name).toBe("Renamed");
  });
});
