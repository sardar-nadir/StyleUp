import "server-only";

import { sql } from "drizzle-orm";

import { getDb } from "@/infrastructure/db/client";
import { rateLimits } from "@/infrastructure/db/schema";

import type { RateLimiter } from "./rate-limit";

/**
 * Shared fixed-window limiter on the `rate_limits` table, for application routes
 * (authentication routes use Better Auth's own limiter on the same table).
 *
 * One atomic INSERT ... ON CONFLICT DO UPDATE: PostgreSQL locks the row for the
 * statement, so concurrent requests on any number of instances count exactly.
 * Keys are namespaced `app:<scope>:<identity>`, so they cannot collide with
 * Better Auth's `<ip>|<path>` keys.
 */
export function createDatabaseRateLimiter({
  scope,
  limit,
  windowSeconds,
}: {
  scope: string;
  limit: number;
  windowSeconds: number;
}): RateLimiter {
  const windowMs = windowSeconds * 1000;
  return {
    async consume(identity) {
      const key = `app:${scope}:${identity}`;
      const now = Date.now();
      const result = await getDb().execute<{
        count: number;
        last_request: string;
      }>(sql`
        INSERT INTO ${rateLimits} (key, count, last_request)
        VALUES (${key}, 1, ${now})
        ON CONFLICT (key) DO UPDATE SET
          count = CASE WHEN ${rateLimits.lastRequest} <= ${now - windowMs}
                       THEN 1 ELSE least(${rateLimits.count}::bigint + 1, ${limit + 1}) END,
          last_request = CASE WHEN ${rateLimits.lastRequest} <= ${now - windowMs}
                              THEN ${now} ELSE ${rateLimits.lastRequest} END
        RETURNING count, last_request
      `);
      const row = result.rows[0];
      const count = Number(row?.count ?? 1);
      const windowStart = Number(row?.last_request ?? now);
      const allowed = count <= limit;
      return {
        allowed,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((windowStart + windowMs - now) / 1000),
        ),
      };
    },
  };
}

/** Keeps a full day of auth and application windows (the longest runs for one hour). */
export async function pruneStaleRateLimits(
  limit: number,
  now = Date.now(),
): Promise<number> {
  const result = await getDb().execute(sql`
    WITH stale AS (
      SELECT id FROM ${rateLimits}
      WHERE last_request < ${now - 86_400_000}
      ORDER BY last_request, id
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    DELETE FROM ${rateLimits} USING stale
    WHERE ${rateLimits}.id = stale.id
  `);
  return result.rowCount ?? 0;
}
