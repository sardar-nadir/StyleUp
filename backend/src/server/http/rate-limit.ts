import "server-only";

import { RateLimitError } from "@/shared/errors";

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/** Implement this against a shared store before relying on limits in production. */
export interface RateLimiter {
  consume(key: string): Promise<RateLimitResult>;
}

/**
 * Fixed-window limiter held in process memory. On serverless each instance has
 * its own counters, so this only slows bursts; it is not a global limit.
 */
export function createMemoryRateLimiter({
  limit,
  windowMs,
  maxKeys = 10_000,
  now = Date.now,
}: {
  limit: number;
  windowMs: number;
  maxKeys?: number;
  now?: () => number;
}): RateLimiter {
  const windows = new Map<string, { count: number; resetAt: number }>();

  return {
    async consume(key) {
      const time = now();
      let window = windows.get(key);

      if (!window || window.resetAt <= time) {
        windows.delete(key);
        // Bound memory: evict the oldest window when full.
        if (windows.size >= maxKeys) {
          const oldest = windows.keys().next();
          if (!oldest.done) windows.delete(oldest.value);
        }
        window = { count: 0, resetAt: time + windowMs };
        windows.set(key, window);
      }

      window.count += 1;
      return {
        allowed: window.count <= limit,
        retryAfterSeconds: Math.ceil((window.resetAt - time) / 1000),
      };
    },
  };
}

export async function enforceRateLimit(
  limiter: RateLimiter,
  key: string,
): Promise<void> {
  const { allowed, retryAfterSeconds } = await limiter.consume(key);
  if (!allowed) throw new RateLimitError(retryAfterSeconds);
}
