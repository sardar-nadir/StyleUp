import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

import * as schema from "@/infrastructure/db/schema";
import {
  createAuthOptions,
  createAuthServices,
  type GoogleConfig,
} from "@/modules/auth/auth";
import type { AuthServices } from "@/modules/auth/auth-services";

import { AUTH_IP_HEADER } from "@/server/http/frontend-proxy";

import { getTestDb } from "./helpers";

/**
 * A second, differently configured Better Auth instance on the same test
 * database and secret (so cookies from one are valid for the other). Used where
 * a test needs a non-default setting: short token lifetimes, Google, other limits.
 */
export function createTestAuth(
  options: {
    tokenTtlSeconds?: number;
    google?: GoogleConfig;
    rateLimitScale?: number;
    services?: Partial<AuthServices>;
    isProduction?: boolean;
  } = {},
) {
  return betterAuth(
    createAuthOptions({
      baseURL: "http://localhost:3000",
      secret: process.env.BETTER_AUTH_SECRET!,
      isProduction: options.isProduction ?? false,
      database: drizzleAdapter(getTestDb(), {
        provider: "pg",
        schema: {
          user: schema.users,
          session: schema.sessions,
          account: schema.accounts,
          verification: schema.verifications,
          rateLimit: schema.rateLimits,
        },
      }),
      services: { ...createAuthServices(), ...options.services },
      google: options.google,
      tokenTtlSeconds: options.tokenTtlSeconds,
      rateLimitScale: options.rateLimitScale,
    }),
  );
}

export type TestAuth = ReturnType<typeof createTestAuth>;

/** POSTs JSON to a Better Auth instance as the trusted origin. */
export function post(
  instance: TestAuth,
  path: string,
  body: unknown,
  cookie = "",
  ip?: string,
) {
  return instance.handler(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        ...(cookie ? { cookie } : {}),
        ...(ip ? { [AUTH_IP_HEADER]: ip } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

export const signUpBody = (email: string, extra: object = {}) => ({
  name: "Test Person",
  email,
  password: "orbit-lantern-quartz-91",
  accountType: "CLIENT",
  ...extra,
});
