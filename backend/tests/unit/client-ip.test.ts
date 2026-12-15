import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import {
  getFrontendClientIp,
  PROXY_HEADER,
  UNKNOWN_CLIENT_IP,
  verifyFrontendProxy,
} from "@/server/http/frontend-proxy";

vi.mock("@/config/env/server", () => ({ getProxyEnv: () => ({}) }));

const url = "http://localhost:3001/api/v1/worlds";
const secret = "7c".repeat(32);
const now = 1794000000000;
const seal = (ip: string, timestamp = now) => {
  const signature = createHmac("sha256", Buffer.from(secret, "hex"))
    .update(JSON.stringify(["GET", "/api/v1/worlds", "", timestamp, ip]))
    .digest("hex");
  return `${timestamp};${ip};${signature}`;
};

describe("frontend client identity", () => {
  it("uses the same fallback locally for absent and untrusted forwarding metadata", () => {
    const inputs: HeadersInit[] = [
      {},
      { "x-forwarded-for": "203.0.113.7" },
      { "x-forwarded-for": "192.0.2.4, 203.0.113.7" },
      { "x-vercel-forwarded-for": "203.0.113.7" },
    ];
    for (const headers of inputs) {
      expect(getFrontendClientIp(new Request(url, { headers }))).toBe(
        UNKNOWN_CLIENT_IP,
      );
    }
  });

  it("uses only the signed address, with a fallback for a signed missing address", () => {
    const request = (ip: string) =>
      new Request(url, {
        headers: {
          [PROXY_HEADER]: seal(ip),
          "x-forwarded-for": "198.51.100.11",
        },
      });
    expect(verifyFrontendProxy(request("203.0.113.7"), secret, now)).toBe(
      "203.0.113.7",
    );
    expect(verifyFrontendProxy(request(""), secret, now)).toBe(
      UNKNOWN_CLIENT_IP,
    );
  });

  it("rejects missing, altered, stale and cross-route assertions", () => {
    const trusted = seal("203.0.113.7");
    for (const request of [
      new Request(url),
      new Request(url, {
        headers: { [PROXY_HEADER]: trusted.replace("113.7", "113.9") },
      }),
      new Request(url, {
        headers: { [PROXY_HEADER]: seal("203.0.113.7", now - 31_000) },
      }),
      new Request(url + "?q=changed", { headers: { [PROXY_HEADER]: trusted } }),
      new Request(url, {
        method: "POST",
        headers: { [PROXY_HEADER]: trusted },
      }),
    ]) {
      expect(() => verifyFrontendProxy(request, secret, now)).toThrow();
    }
  });
});
