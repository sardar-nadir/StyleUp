import { describe, expect, it } from "vitest";

import { buildContentSecurityPolicy } from "@/config/security-headers";

describe("content security policy", () => {
  it("is restrictive in production", () => {
    const csp = buildContentSecurityPolicy({ isDevelopment: false });

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("allows only the configured storage origins", () => {
    const csp = buildContentSecurityPolicy({
      isDevelopment: false,
      r2AccountId: "abc123",
      mediaBaseUrl: "https://media.example/path",
    });

    expect(csp).toContain(
      "connect-src 'self' https://abc123.r2.cloudflarestorage.com",
    );
    expect(csp).toContain("img-src 'self' data: blob: https://media.example");
  });

  it("ignores an account ID that could inject directives", () => {
    const csp = buildContentSecurityPolicy({
      isDevelopment: false,
      r2AccountId: "x; script-src *",
    });

    expect(csp).not.toContain("script-src *");
  });

  it("allows the configured jurisdiction endpoint and ignores invalid values", () => {
    const options = { isDevelopment: false, r2AccountId: "abc123" };
    expect(
      buildContentSecurityPolicy({ ...options, r2Jurisdiction: "us" }),
    ).toContain(
      "connect-src 'self' https://abc123.us.r2.cloudflarestorage.com",
    );
    expect(
      buildContentSecurityPolicy({
        ...options,
        r2Jurisdiction: "us; script-src *",
      }),
    ).not.toContain("abc123");
  });
});
