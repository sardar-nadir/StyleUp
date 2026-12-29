import "server-only";

import type { BetterAuthOptions } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { accounts } from "@/infrastructure/db/schema";
import { requestedGlowIdSchema } from "@/modules/glow-id/glow-id.schemas";
import { InternalError } from "@/shared/errors";
import { singleLine } from "@/shared/validation/text";

import { getAuthTransaction } from "./auth-adapter";
import type { AuthServices } from "./auth-services";
import { publicRoleSchema } from "./auth.schemas";
import {
  checkPassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_PROBLEM_MESSAGES,
} from "./password-policy";
import { isPublicRole, isRole, type Role } from "./roles";

/**
 * Registration body. Strict on purpose: `role`, `status`, `emailVerified`, ids
 * and any unknown key are rejected rather than ignored, so a client can never
 * even attempt mass assignment. Only `accountType` selects CLIENT or PROFESSIONAL.
 */
export const signUpBodySchema = z.strictObject({
  name: singleLine(100).refine((name) => !/\p{Cc}/u.test(name)),
  email: z
    .string()
    .trim()
    .max(254)
    .pipe(z.email())
    .refine((email) => {
      const [local, domain] = email.split("@");
      return (
        domain !== undefined &&
        local!.length <= 64 &&
        domain
          .split(".")
          .every((label) => label.length <= 63 && !label.endsWith("-"))
      );
    }),
  password: z.string().max(PASSWORD_MAX_LENGTH * 2),
  accountType: publicRoleSchema,
  glowId: requestedGlowIdSchema.optional(),
  callbackURL: z.string().max(2048).optional(),
});

function badRequest(code: string, message: string): never {
  throw new APIError("BAD_REQUEST", { code, message });
}

function assertStrongPassword(password: unknown, email?: string): void {
  if (typeof password !== "string") {
    badRequest("INVALID_REQUEST", "Password is required");
  }
  const problem = checkPassword(password, { email });
  if (problem) badRequest("WEAK_PASSWORD", PASSWORD_PROBLEM_MESSAGES[problem]);
}

const asRole = (value: unknown): Role | undefined =>
  isRole(value) ? value : undefined;

function requestIdOf(request?: Request | null): string | undefined {
  const id = request?.headers.get("x-request-id");
  return id && /^[A-Za-z0-9_-]{8,128}$/.test(id) ? id : undefined;
}

/** Runs before the matching Better Auth endpoint: validation and forced options. */
export function createBeforeHook(recoveryAvailable = () => true) {
  return createAuthMiddleware(async (ctx) => {
    if (ctx.path === "/request-password-reset" && !recoveryAvailable()) {
      throw new APIError("SERVICE_UNAVAILABLE", {
        code: "PASSWORD_RECOVERY_UNAVAILABLE",
        message: "Password recovery is temporarily unavailable.",
      });
    }
    if (ctx.path === "/sign-up/email") {
      const parsed = signUpBodySchema.safeParse(ctx.body);
      if (!parsed.success) {
        // Names the offending fields, never their values.
        const fields = [
          ...new Set(parsed.error.issues.flatMap((i) => i.path.map(String))),
        ];
        if (fields.includes("email"))
          badRequest("INVALID_EMAIL", "Enter a valid email address.");
        if (fields.includes("glowId"))
          badRequest("INVALID_GLOW_ID", "Choose a valid, unreserved GlowID.");
        badRequest(
          "INVALID_REQUEST",
          `Invalid registration data${fields.length ? `: ${fields.join(", ")}` : ""}`,
        );
      }
      assertStrongPassword(parsed.data.password, parsed.data.email);
      return { context: { ...ctx, body: parsed.data } };
    }

    if (ctx.path === "/reset-password") {
      assertStrongPassword(
        (ctx.body as { newPassword?: unknown } | undefined)?.newPassword,
      );
      return;
    }

    if (ctx.path === "/change-password") {
      const body = (ctx.body ?? {}) as Record<string, unknown>;
      assertStrongPassword(body.newPassword);
      // Changing a password always signs out every other device.
      return {
        context: { ...ctx, body: { ...body, revokeOtherSessions: true } },
      };
    }
    return;
  });
}

/** Runs after a successful endpoint: security audit trail. Best effort, never blocks. */
export function createAfterHook(services: AuthServices) {
  return createAuthMiddleware(async (ctx) => {
    // A failed endpoint leaves an APIError (or an error response) in `returned`.
    const returned: unknown = ctx.context.returned;
    if (
      returned instanceof Error ||
      (returned instanceof Response && !returned.ok)
    ) {
      return;
    }
    const actor = ctx.context.session?.user ?? ctx.context.newSession?.user;
    if (!actor) return;
    const base = {
      actorUserId: actor.id,
      actorRole: asRole(actor.role),
      resourceType: "session" as const,
      requestId: requestIdOf(ctx.request),
    };

    switch (ctx.path) {
      case "/change-password":
        await services.audit({
          ...base,
          action: "auth.password_changed",
          resourceType: "user",
          resourceId: actor.id,
        });
        break;
      case "/revoke-session":
      case "/revoke-sessions":
      case "/revoke-other-sessions":
        await services.audit({
          ...base,
          action: "session.revoked",
          metadata: { scope: ctx.path.slice(1) },
        });
        break;
    }
  });
}

export function createDatabaseHooks(
  services: AuthServices,
): NonNullable<BetterAuthOptions["databaseHooks"]> {
  return {
    verification: {
      delete: {
        before: async (verification, ctx) => {
          if (
            ctx?.path !== "/reset-password" ||
            !verification.identifier.startsWith("reset-password:") ||
            verification.expiresAt <= new Date()
          ) {
            return;
          }

          // The reset consumes the token and writes the password in one transaction.
          // Lock the credential so parallel resets compare with the latest password.
          const tx = getAuthTransaction();
          if (!tx) {
            throw new InternalError({
              internalMessage:
                "Password reset must run in the auth transaction",
            });
          }
          const [credential] = await tx
            .select({ hash: accounts.password })
            .from(accounts)
            .where(
              and(
                eq(accounts.userId, verification.value),
                eq(accounts.accountId, verification.value),
                eq(accounts.providerId, "credential"),
              ),
            )
            .for("update");
          if (
            credential?.hash &&
            (await ctx.context.password.verify({
              hash: credential.hash,
              password: ctx.body.newPassword,
            }))
          ) {
            badRequest(
              "PASSWORD_UNCHANGED",
              "Choose a password that is different from your current one.",
            );
          }
        },
      },
    },
    account: {
      create: {
        before: async (
          account: { userId: string; providerId: string },
          ctx?: { path?: string; body?: unknown } | null,
        ) => {
          if (
            ctx?.path !== "/sign-up/email" ||
            account.providerId !== "credential"
          )
            return;
          const requested = (ctx.body as { glowId?: unknown } | undefined)
            ?.glowId;
          if (requested === undefined) return;
          const parsed = requestedGlowIdSchema.safeParse(requested);
          if (!parsed.success)
            badRequest("INVALID_GLOW_ID", "Choose a valid, unreserved GlowID.");
          if (
            !(await services.claimRegistration(account.userId, parsed.data))
          ) {
            throw new APIError("CONFLICT", {
              code: "GLOW_ID_TAKEN",
              message: "This GlowID is already taken.",
            });
          }
        },
      },
    },
    session: {
      create: {
        // A disabled account can never obtain a new session.
        before: async (session: { userId: string }) => {
          if (!(await services.isActive(session.userId))) {
            throw new APIError("FORBIDDEN", { message: "Account is disabled" });
          }
        },
        after: async (
          session: { userId: string } | null,
          ctx?: { request?: Request | null } | null,
        ) => {
          if (!session) return;
          await services.audit({
            action: "auth.signed_in",
            actorUserId: session.userId,
            resourceType: "user",
            resourceId: session.userId,
            requestId: requestIdOf(ctx?.request),
          });
        },
      },
    },
    user: {
      create: {
        /**
         * Second line of defence behind the strict body schema: Better Auth
         * itself can never write ADMIN, and only an email sign-up (whose body
         * was validated above) may pick CLIENT or PROFESSIONAL. Social
         * sign-ins always start as CLIENT without an identity, and must go
         * through POST /users/me/onboarding.
         */
        before: async (
          user: Record<string, unknown>,
          ctx?: { path?: string; body?: unknown } | null,
        ) => {
          if (user.role !== undefined && !isPublicRole(user.role)) {
            throw new APIError("FORBIDDEN", {
              message: "Role cannot be assigned",
            });
          }
          if (ctx?.path === "/sign-up/email") {
            const type = publicRoleSchema.safeParse(
              (ctx.body as { accountType?: unknown } | undefined)?.accountType,
            );
            if (!type.success) {
              badRequest(
                "INVALID_REQUEST",
                "Invalid registration data: accountType",
              );
            }
            return { data: { role: type.data } };
          }
          return { data: { role: "CLIENT" as const } };
        },
        after: async (
          user: { id: string; name: string; role?: unknown } | null,
          ctx?: {
            path?: string;
            body?: unknown;
            request?: Request | null;
          } | null,
        ) => {
          if (!user) return;
          const emailSignUp = ctx?.path === "/sign-up/email";
          if (
            emailSignUp &&
            (ctx?.body as { glowId?: unknown } | undefined)?.glowId ===
              undefined
          ) {
            try {
              await services.provisionIdentity({
                id: user.id,
                name: user.name,
                role: String(user.role),
              });
            } catch {
              // The account exists with its chosen role; the identity is created
              // on first use (users.service getIdentityState). Never fail sign-up.
              services.log(
                "error",
                "identity provisioning failed; will repair on first use",
                {
                  userId: user.id,
                },
              );
            }
          }
          await services.audit({
            action: "account.registered",
            actorUserId: user.id,
            actorRole: asRole(user.role),
            resourceType: "user",
            resourceId: user.id,
            requestId: requestIdOf(ctx?.request),
            metadata: { method: emailSignUp ? "email" : "social" },
          });
        },
      },
      update: {
        before: async (user: Record<string, unknown>) => {
          if (user.role !== undefined && !isPublicRole(user.role)) {
            throw new APIError("FORBIDDEN", {
              message: "Role cannot be assigned",
            });
          }
        },
      },
    },
  };
}
