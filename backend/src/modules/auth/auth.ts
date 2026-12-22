/**
 * Better Auth configuration. Mounted at /api/auth (see
 * src/app/api/auth/[...all]/route.ts); browsers reach it through the frontend's
 * same-origin proxy. Tables: src/infrastructure/db/schema/auth.ts.
 * See docs/authentication.md.
 */
import "server-only";

import { betterAuth, type BetterAuthOptions } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import type { GoogleOptions } from "better-auth/social-providers";

import { getAuthEnv, getRuntimeEnv } from "@/config/env/server";
import { getDb } from "@/infrastructure/db/client";
import {
  emailDeliveryAvailable,
  getEmailTransport,
} from "@/infrastructure/email";
import { AUTH_IP_HEADER } from "@/server/http/frontend-proxy";
import { getLogger } from "@/infrastructure/logging/logger";
import { recordAuditBestEffort } from "@/modules/audit/audit.service";
import {
  provisionIdentity,
  provisionRegisteredIdentity,
} from "@/modules/users/users.service";

import { emailVerificationRequired } from "./email-verification-policy";
import { isAccountActive } from "./account-status";
import { createAuthAdapter, getAuthTransaction } from "./auth-adapter";
import { InternalError } from "@/shared/errors";
import {
  createAfterHook,
  createBeforeHook,
  createDatabaseHooks,
} from "./auth-hooks";
import { passwordResetEmail, verificationEmail } from "./auth-emails";
import type { AuthServices } from "./auth-services";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password-policy";
import { ROLES } from "./roles";

const DAY_IN_SECONDS = 60 * 60 * 24;
/** Verification and reset links are valid for one hour. */
const TOKEN_TTL_SECONDS = 60 * 60;

/**
 * Per-IP, per-path limits (`<ip>|<path>`), stored in the shared rate_limits table
 * with Better Auth's atomic compare-and-set update, so they hold across
 * instances and under concurrency. Deliberately NOT keyed by email: keying by
 * target account would let anyone lock a victim out by hammering their address.
 * `scale` multiplies every maximum (AUTH_RATE_LIMIT_SCALE).
 */
export function authRateLimitRules(scale = 1) {
  const rule = (window: number, max: number) => ({
    window,
    max: Math.max(1, Math.round(max * scale)),
  });
  return {
    "/sign-up/email": rule(600, 5),
    "/sign-in/email": rule(60, 10),
    "/sign-in/social": rule(600, 20),
    "/callback/*": rule(600, 30),
    "/request-password-reset": rule(3600, 5),
    "/reset-password": rule(600, 10),
    "/reset-password/*": rule(600, 10),
    "/send-verification-email": rule(3600, 5),
    "/verify-email": rule(600, 20),
    "/change-password": rule(600, 5),
    "/revoke-session": rule(60, 20),
    "/revoke-sessions": rule(60, 20),
    "/revoke-other-sessions": rule(60, 20),
    "/get-session": rule(60, 300),
  };
}

/** clientId and clientSecret; tests may add `verifyIdToken` / `getUserInfo` to simulate Google. */
export type GoogleConfig = Pick<
  GoogleOptions,
  "clientId" | "clientSecret" | "verifyIdToken" | "getUserInfo"
>;

export function createAuthOptions({
  baseURL,
  secret,
  database,
  isProduction,
  services,
  google,
  rateLimitScale = 1,
  verificationRequired = true,
  recoveryAvailable = () => true,
  tokenTtlSeconds = TOKEN_TTL_SECONDS,
}: {
  /** The frontend's public origin: the browser's address, not this server's port. */
  baseURL: string;
  secret: string;
  database: BetterAuthOptions["database"];
  isProduction: boolean;
  services: AuthServices;
  /** Enabled only when both credentials exist. */
  google?: GoogleConfig;
  rateLimitScale?: number;
  verificationRequired?: boolean;
  recoveryAvailable?: () => boolean;
  tokenTtlSeconds?: number;
}) {
  const origin = new URL(baseURL).origin;

  return {
    appName: "StyleUp",
    baseURL,
    secret,
    database,
    trustedOrigins: [origin],
    telemetry: { enabled: false },
    user: {
      additionalFields: {
        role: {
          type: [...ROLES],
          required: true,
          defaultValue: "CLIENT",
          // Rejects `role` in sign-up and profile-update payloads.
          input: false,
        },
        // Lifecycle state managed by administrators, never by the user.
        status: {
          type: ["active", "disabled"],
          required: true,
          defaultValue: "active",
          input: false,
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      // Unverified users may sign in (to verify), but sensitive features check
      // `emailVerified` server-side (requireVerifiedUser).
      requireEmailVerification: false,
      autoSignIn: true,
      resetPasswordTokenExpiresIn: tokenTtlSeconds,
      // Reset invalidates every session, in case the account was compromised.
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        // Link straight to the frontend page and ignore any client-supplied
        // redirect: no open redirect is possible. The page POSTs the token to
        // /api/auth/reset-password.
        const url = new URL("/reset-password", origin);
        url.searchParams.set("token", token);
        await services.sendEmail(
          passwordResetEmail(user.email, url.toString()),
        );
      },
      onPasswordReset: async ({ user }) => {
        await services.audit({
          action: "auth.password_reset",
          actorUserId: user.id,
          resourceType: "user",
          resourceId: user.id,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: verificationRequired,
      sendOnSignIn: false,
      autoSignInAfterVerification: true,
      expiresIn: tokenTtlSeconds,
      sendVerificationEmail: async ({ user, url }) => {
        // `url` carries a callbackURL that Better Auth validated against
        // trustedOrigins (it defaults to "/"); when the client chose none, land
        // on our own confirmation page instead.
        const link = new URL(url);
        const chosen = link.searchParams.get("callbackURL");
        if (!chosen || chosen === "/") {
          link.searchParams.set(
            "callbackURL",
            new URL("/email-verified", origin).toString(),
          );
        }
        await services.sendEmail(
          verificationEmail(user.email, link.toString()),
        );
      },
      afterEmailVerification: async (user) => {
        await services.audit({
          action: "auth.email_verified",
          actorUserId: user.id,
          resourceType: "user",
          resourceId: user.id,
        });
      },
    },
    socialProviders: google
      ? { google: { ...google, prompt: "select_account" as const } }
      : {},
    account: {
      accountLinking: {
        enabled: true,
        // A social sign-in is never linked to an existing account on its own.
        // Linking requires being signed in already (POST /link-social). This
        // closes account takeover through a pre-registered or unverified email.
        disableImplicitLinking: true,
        requireLocalEmailVerified: true,
        // Linking an account with a different email is refused (default).
        allowDifferentEmails: false,
      },
    },
    session: {
      expiresIn: 7 * DAY_IN_SECONDS,
      // Expiry slides forward at most once a day while the user is active.
      updateAge: DAY_IN_SECONDS,
      // No cookie cache, so revocation, disabling and role changes apply immediately.
      cookieCache: { enabled: false },
    },
    rateLimit: {
      enabled: true,
      // Database storage is shared across serverless instances.
      storage: "database",
      window: 60,
      max: 100,
      customRules: authRateLimitRules(rateLimitScale),
    },
    advanced: {
      // Ids are UUIDs, matching the uuid primary keys in the schema.
      database: { generateId: "uuid" },
      // Never skipped, not even when NODE_ENV=test (Better Auth's default there).
      disableOriginCheck: false,
      disableCSRFCheck: false,
      cookiePrefix: "styleup",
      useSecureCookies: isProduction,
      // Host-only cookies (no Domain attribute) on the frontend's origin, path /.
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: isProduction,
        path: "/",
      },
      ipAddress: {
        ipAddressHeaders: [AUTH_IP_HEADER],
      },
    },
    hooks: {
      before: createBeforeHook(recoveryAvailable),
      after: createAfterHook(services),
    },
    databaseHooks: createDatabaseHooks(services),
    logger: {
      // Extra arguments may hold user records, so only errors are forwarded.
      log: (level, message, ...args) => {
        const err = args.find((arg) => arg instanceof Error);
        getLogger()[level]({ err, source: "better-auth" }, message);
      },
    },
    // Must stay last: applies cookies set from Server Actions.
    plugins: [nextCookies()],
  } satisfies BetterAuthOptions;
}

/** The real implementations of everything the configuration depends on. */
export function createAuthServices(): AuthServices {
  const logger = getLogger();
  return {
    isActive: (userId) => isAccountActive(userId, getAuthTransaction()),
    async sendEmail(message) {
      try {
        await getEmailTransport().send(message);
      } catch (err) {
        // No address, link or provider body is logged; the caller gets a generic response.
        logger.error(
          { err: { name: (err as Error).name } },
          "email delivery failed",
        );
      }
    },
    provisionIdentity,
    claimRegistration(userId, glowId) {
      const tx = getAuthTransaction();
      if (!tx)
        throw new InternalError({
          internalMessage:
            "GlowID registration must run in the auth transaction",
        });
      return provisionRegisteredIdentity(tx, userId, glowId);
    },
    audit: recordAuditBestEffort,
    log: (level, message, fields) => logger[level](fields ?? {}, message),
  };
}

function createAuth() {
  const env = getAuthEnv();
  const google =
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
        }
      : undefined;
  return betterAuth(
    createAuthOptions({
      baseURL: env.BETTER_AUTH_URL,
      secret: env.BETTER_AUTH_SECRET,
      database: createAuthAdapter(getDb()),
      isProduction: getRuntimeEnv().NODE_ENV === "production",
      services: createAuthServices(),
      google,
      rateLimitScale: env.AUTH_RATE_LIMIT_SCALE,
      verificationRequired: emailVerificationRequired(),
      recoveryAvailable: emailDeliveryAvailable,
    }),
  );
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  return (auth ??= createAuth());
}
