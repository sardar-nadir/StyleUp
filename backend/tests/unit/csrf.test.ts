import { describe, expect, it } from "vitest";

import { assertSameOrigin } from "@/server/http/csrf";
import { ForbiddenError } from "@/shared/errors";

const appUrl = "https://styleup.example";

const request = (method: string, headers: Record<string, string> = {}) =>
  new Request(`${appUrl}/api/x`, { method, headers });

describe("assertSameOrigin", () => {
  it.each([
    request("GET", { origin: "https://evil.example" }),
    request("POST", { origin: appUrl }),
    request("DELETE", { "sec-fetch-site": "same-origin" }),
  ])("allows $method requests it can trust", (input) => {
    expect(() => assertSameOrigin(input, appUrl)).not.toThrow();
  });

  it.each([
    request("POST", { origin: "https://evil.example" }),
    request("POST", { origin: "null" }),
    request("PATCH", { "sec-fetch-site": "same-site" }),
    request("POST"),
  ])("rejects untrusted $method requests", (input) => {
    expect(() => assertSameOrigin(input, appUrl)).toThrow(ForbiddenError);
  });
});
