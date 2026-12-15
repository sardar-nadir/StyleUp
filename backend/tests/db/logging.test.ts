import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const entries: { level: string; bindings: object; args: unknown[] }[] = [];

vi.mock("@/infrastructure/logging/logger", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/infrastructure/logging/logger")>();
  const make = (bindings: object): Record<string, unknown> => {
    const record =
      (level: string) =>
      (...args: unknown[]) => {
        entries.push({ level, bindings, args });
      };
    return {
      info: record("info"),
      warn: record("warn"),
      error: record("error"),
      debug: record("debug"),
      child: (more: object) => make({ ...bindings, ...more }),
    };
  };
  return { ...actual, getLogger: () => make({}) };
});

import { auth, mailbox, register } from "./app";
import { closePool, dbEnabled, resetData } from "./helpers";

describe.skipIf(!dbEnabled)("log hygiene", () => {
  beforeEach(async () => {
    await resetData();
    mailbox.clear();
    entries.length = 0;
  });
  afterAll(closePool);

  it("logs the path only, never tokens, query strings or addresses", async () => {
    const { email } = await register();
    const link = mailbox.lastLink(email)!;
    const token = new URL(link).searchParams.get("token")!;
    const url = new URL(link);
    entries.length = 0;

    await auth("GET", url.pathname.replace(/^\/api\/auth/, "") + url.search, {
      origin: null,
    });
    await auth("POST", "/sign-in/email", {
      body: { email, password: "orbit-lantern-quartz-91" },
    });
    await auth("POST", "/sign-in/email", {
      body: { email, password: "wrong-wrong-wrong-wrong-1" },
    });

    expect(entries.length).toBeGreaterThan(0);
    const text = JSON.stringify(entries);
    expect(text).toContain("/api/auth/verify-email");
    for (const secret of [
      token,
      "token=",
      email,
      "orbit-lantern-quartz-91",
      "wrong-wrong-wrong-wrong-1",
      "callbackURL",
    ]) {
      expect(
        text,
        `logs must not contain ${secret.slice(0, 8)}…`,
      ).not.toContain(secret);
    }
  });

  it("never logs an email's contents or link when provisioning or sending fails", async () => {
    const { createTestAuth, post, signUpBody } = await import("./auth-factory");
    const failing = createTestAuth({
      services: {
        sendEmail: async () => {
          throw new Error("simulated provider outage");
        },
      },
    });
    entries.length = 0;
    const response = await post(
      failing,
      "/sign-up/email",
      signUpBody("quiet@example.com"),
    );
    expect(response.status).toBeLessThan(500);
    const text = JSON.stringify(entries);
    expect(text).not.toContain("quiet@example.com");
    expect(text).not.toContain("verify-email?token");
  });
});
