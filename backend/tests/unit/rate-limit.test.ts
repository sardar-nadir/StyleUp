import { describe, expect, it } from "vitest";

import {
  createMemoryRateLimiter,
  enforceRateLimit,
} from "@/server/http/rate-limit";
import { RateLimitError } from "@/shared/errors";

describe("memory rate limiter", () => {
  it("blocks over the limit and resets after the window", async () => {
    let time = 0;
    const limiter = createMemoryRateLimiter({
      limit: 2,
      windowMs: 1000,
      now: () => time,
    });

    await enforceRateLimit(limiter, "a");
    await enforceRateLimit(limiter, "a");
    await expect(enforceRateLimit(limiter, "a")).rejects.toThrow(
      RateLimitError,
    );
    await expect(enforceRateLimit(limiter, "b")).resolves.toBeUndefined();

    time = 1000;
    await expect(enforceRateLimit(limiter, "a")).resolves.toBeUndefined();
  });

  it("bounds the number of tracked keys", async () => {
    const limiter = createMemoryRateLimiter({
      limit: 1,
      windowMs: 1000,
      maxKeys: 1,
    });

    await limiter.consume("a");
    await limiter.consume("b");

    expect((await limiter.consume("a")).allowed).toBe(true);
  });
});
