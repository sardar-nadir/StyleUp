import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { GET as health } from "@/app/api/health/route";
import { GET as apiRoot } from "@/app/api/v1/route";
import { createMemoryRateLimiter } from "@/server/http/rate-limit";
import { createRouteHandler } from "@/server/http/route-handler";
import { ok } from "@/server/http/responses";
import { NotFoundError } from "@/shared/errors";

const segment = { params: Promise.resolve({}) };

const request = (method = "GET", headers: Record<string, string> = {}) =>
  new NextRequest("http://localhost:3000/api/test", { method, headers });

describe("health route", () => {
  it("reports liveness only, without any configuration", async () => {
    const response = await health(request(), segment);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { status: "ok" } });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-request-id")).toBeTruthy();
  });
});

describe("versioned API root", () => {
  it("identifies the API version", async () => {
    const response = await apiRoot(request(), segment);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { version: "v1" } });
  });
});

describe("createRouteHandler", () => {
  it("maps application errors and correlates them", async () => {
    const handler = createRouteHandler(() => {
      throw new NotFoundError();
    });

    const response = await handler(
      request("GET", { "x-request-id": "trace-0001" }),
      segment,
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      error: { code: "NOT_FOUND", requestId: "trace-0001" },
    });
  });

  it("does not leak unexpected errors", async () => {
    const handler = createRouteHandler(async () => {
      throw new Error("connect ECONNREFUSED 10.0.0.5:5432");
    });

    const response = await handler(request(), segment);

    expect(response.status).toBe(500);
    expect(await response.text()).not.toMatch(/ECONNREFUSED|10\.0\.0\.5|at /);
  });

  it("blocks cross-origin writes before the handler runs", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    const spy = vi.fn(() => ok(null));
    const handler = createRouteHandler(spy);

    const blocked = await handler(
      request("POST", { origin: "https://evil.example" }),
      segment,
    );
    const allowed = await handler(
      request("POST", { origin: "http://localhost:3000" }),
      segment,
    );

    expect(blocked.status).toBe(403);
    expect(allowed.status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("limits a client across every URL of a dynamic route", async () => {
    const handler = createRouteHandler(() => ok(null), {
      rateLimiter: createMemoryRateLimiter({ limit: 1, windowMs: 60_000 }),
    });

    const get = (id: number) =>
      handler(new NextRequest(`http://localhost:3000/api/x/${id}`), segment);

    expect((await get(1)).status).toBe(200);
    expect((await get(2)).status).toBe(429);
  });
});
