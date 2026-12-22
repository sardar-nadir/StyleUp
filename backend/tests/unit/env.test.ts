import { describe, expect, it } from "vitest";

import {
  appEnvSchema,
  authEnvSchema,
  databaseEnvSchema,
  emailEnvSchema,
  emailVerificationEnvSchema,
  migrationEnvSchema,
  parseEnv,
  proxyEnvSchema,
} from "@/config/env/schemas";

describe("environment validation", () => {
  it("names invalid variables without echoing their values", () => {
    const run = () =>
      parseEnv(authEnvSchema, {
        BETTER_AUTH_URL: "http://localhost:3000",
        BETTER_AUTH_SECRET: "too-short-value",
      });

    expect(run).toThrow(/BETTER_AUTH_SECRET/);
    expect(run).not.toThrow(/too-short-value/);
  });

  it("requires https for non-loopback application URLs", () => {
    const parse = (url: string) =>
      appEnvSchema.safeParse({ BETTER_AUTH_URL: url }).success;

    expect(parse("http://example.com")).toBe(false);
    expect(parse("https://example.com")).toBe(true);
    expect(parse("http://localhost:3000")).toBe(true);
  });

  it("accepts only postgres URLs and defaults the pool size", () => {
    expect(
      databaseEnvSchema.safeParse({ DATABASE_URL: "mysql://h/db" }).success,
    ).toBe(false);
    expect(
      parseEnv(databaseEnvSchema, {
        DATABASE_URL: "postgres://localhost/db",
        DATABASE_POOL_MAX: "",
      }).DATABASE_POOL_MAX,
    ).toBe(5);
  });

  it("treats empty optional variables as unset", () => {
    expect(
      parseEnv(migrationEnvSchema, {
        DATABASE_URL: "",
        DATABASE_MIGRATION_URL: "",
        DATABASE_URL_UNPOOLED: "",
      }),
    ).toEqual({});
  });

  it("defaults to requiring email verification and parses only literal true or false", () => {
    const read = (value?: string) =>
      emailVerificationEnvSchema.parse({ EMAIL_VERIFICATION_REQUIRED: value })
        .EMAIL_VERIFICATION_REQUIRED;
    expect(read()).toBe(true);
    expect(read("true")).toBe(true);
    expect(read("false")).toBe(false);
    for (const value of ["", "FALSE", " false", "0", "off"])
      expect(() => read(value)).toThrow();
  });

  describe("optional providers", () => {
    const auth = (extra: Record<string, string>) =>
      authEnvSchema.safeParse({
        BETTER_AUTH_URL: "http://localhost:3000",
        BETTER_AUTH_SECRET: "x".repeat(32),
        ...extra,
      });

    it("starts with neither Google nor email configured", () => {
      expect(auth({}).success).toBe(true);
      expect(emailEnvSchema.safeParse({}).success).toBe(true);
      expect(
        auth({ GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" }).success,
      ).toBe(true);
    });

    it("rejects half-configured Google", () => {
      expect(auth({ GOOGLE_CLIENT_ID: "1234567890-abc" }).success).toBe(false);
      expect(auth({ GOOGLE_CLIENT_SECRET: "1234567890-abc" }).success).toBe(
        false,
      );
      expect(
        auth({
          GOOGLE_CLIENT_ID: "1234567890-abc",
          GOOGLE_CLIENT_SECRET: "1234567890-abc",
        }).success,
      ).toBe(true);
    });

    it("rejects half-configured email and malformed senders", () => {
      expect(
        emailEnvSchema.safeParse({ RESEND_API_KEY: "re_1234567890" }).success,
      ).toBe(false);
      expect(
        emailEnvSchema.safeParse({ EMAIL_FROM: "no-reply@example.com" })
          .success,
      ).toBe(false);
      expect(
        emailEnvSchema.safeParse({
          RESEND_API_KEY: "re_1234567890",
          EMAIL_FROM: "StyleUp <no-reply@example.com>",
        }).success,
      ).toBe(true);
      expect(
        emailEnvSchema.safeParse({
          RESEND_API_KEY: "re_1234567890",
          EMAIL_FROM: "bad\r\nBcc: x@y.z",
        }).success,
      ).toBe(false);
    });

    it("bounds the rate-limit scale and validates the proxy key", () => {
      expect(auth({ AUTH_RATE_LIMIT_SCALE: "0" }).success).toBe(false);
      expect(auth({ AUTH_RATE_LIMIT_SCALE: "11" }).success).toBe(false);
      expect(auth({ AUTH_RATE_LIMIT_SCALE: "2" }).success).toBe(true);
      expect(
        proxyEnvSchema.safeParse({ STYLEUP_PROXY_SECRET: "bf".repeat(32) })
          .success,
      ).toBe(true);
      expect(
        proxyEnvSchema.safeParse({ STYLEUP_PROXY_SECRET: "not-hex" }).success,
      ).toBe(false);
      expect(proxyEnvSchema.parse({ VERCEL: "1" }).required).toBe(true);
      expect(
        proxyEnvSchema.parse({ BETTER_AUTH_URL: "https://styleup.example" })
          .required,
      ).toBe(true);
      expect(
        proxyEnvSchema.parse({
          BETTER_AUTH_URL: "http://localhost:3010",
          NODE_ENV: "production",
        }).required,
      ).toBe(false);
    });

    it("never echoes a secret value in an error", () => {
      const result = auth({ GOOGLE_CLIENT_ID: "super-secret-client-id" });
      expect(JSON.stringify(result.error?.issues)).not.toContain(
        "super-secret-client-id",
      );
    });
  });
});
