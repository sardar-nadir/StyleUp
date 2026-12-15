import "server-only";

import { createDatabaseRateLimiter } from "./db-rate-limit";

/**
 * Shared (database-backed) budgets for application routes. Authentication routes
 * have their own rules (modules/auth/auth.ts authRateLimitRules).
 * Created lazily: a limiter costs nothing until its first request.
 */
export const publicReadLimiter = createDatabaseRateLimiter({
  scope: "public-read",
  limit: 120,
  windowSeconds: 60,
});

/** Keyed by user id, not IP: one person's budget does not depend on their network. */
export const accountWriteLimiter = createDatabaseRateLimiter({
  scope: "account-write",
  limit: 30,
  windowSeconds: 60,
});

export const accountReadLimiter = createDatabaseRateLimiter({
  scope: "account-read",
  limit: 300,
  windowSeconds: 60,
});
