/**
 * Pure environment schemas. This file holds no values and reads nothing from
 * `process.env`, so tooling outside the Next.js runtime (drizzle.config.ts,
 * tests) can import it. Application code uses `./server` or `./public`.
 */
import { z } from "zod";

import { r2JurisdictionSchema } from "../r2-endpoint";

/** `.env` files express "unset" as `KEY=`, so treat empty strings as missing. */
const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);

const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(emptyToUndefined, schema.optional());

const postgresUrl = z.url({ protocol: /^postgres(ql)?$/ });
const httpUrl = z.url({ protocol: /^https?$/ });

const isLoopback = (url: string) =>
  ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);

export const runtimeEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  LOG_LEVEL: z.preprocess(
    emptyToUndefined,
    z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
  ),
});

export const databaseEnvSchema = z.object({
  DATABASE_URL: postgresUrl,
  DATABASE_POOL_MAX: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(50).default(5),
  ),
});

export const migrationEnvSchema = z.object({
  DATABASE_URL: optional(postgresUrl),
  DATABASE_MIGRATION_URL: optional(postgresUrl),
  /** Set by `neon init` / `neon env pull`: Neon's direct (non-pooled) URL. */
  DATABASE_URL_UNPOOLED: optional(postgresUrl),
});

export const appEnvSchema = z.object({
  /** Canonical origin of this deployment. Plain HTTP is for loopback only. */
  BETTER_AUTH_URL: httpUrl.refine(
    (url) => url.startsWith("https://") || isLoopback(url),
    "must use https unless it points at localhost",
  ),
});

export const proxyEnvSchema = z
  .object({
    STYLEUP_PROXY_SECRET: optional(
      z
        .string()
        .regex(/^[0-9a-f]{64}$/i, "must be 32 random bytes encoded as hex"),
    ),
    BETTER_AUTH_URL: optional(appEnvSchema.shape.BETTER_AUTH_URL),
    NODE_ENV: runtimeEnvSchema.shape.NODE_ENV,
    VERCEL: z.string().optional(),
  })
  .transform(({ STYLEUP_PROXY_SECRET, BETTER_AUTH_URL, NODE_ENV, VERCEL }) => ({
    STYLEUP_PROXY_SECRET,
    required:
      VERCEL === "1" ||
      (BETTER_AUTH_URL
        ? !isLoopback(BETTER_AUTH_URL)
        : NODE_ENV === "production"),
  }));

export const authEnvSchema = appEnvSchema
  .extend({
    BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
    /** Both or neither: a half-configured Google provider is never enabled. */
    GOOGLE_CLIENT_ID: optional(z.string().min(10)),
    GOOGLE_CLIENT_SECRET: optional(z.string().min(10)),
    /** Multiplies every authentication rate-limit maximum (0.1 to 10). Default 1. */
    AUTH_RATE_LIMIT_SCALE: z.preprocess(
      emptyToUndefined,
      z.coerce.number().min(0.1).max(10).default(1),
    ),
  })
  .superRefine((env, ctx) => {
    if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) {
      ctx.addIssue({
        code: "custom",
        path: ["GOOGLE_CLIENT_ID"],
        message:
          "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set together",
      });
    }
  });

/** Transactional email. Both or neither; neither means no email transport is configured. */
export const emailVerificationEnvSchema = z.object({
  EMAIL_VERIFICATION_REQUIRED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
});

export const emailEnvSchema = z
  .object({
    RESEND_API_KEY: optional(z.string().min(10)),
    EMAIL_FROM: optional(
      z
        .string()
        .max(200)
        .regex(
          /^(?:[^<>\r\n]{1,100} <[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+>|[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)$/,
          'must look like "StyleUp <no-reply@example.com>" or "no-reply@example.com"',
        ),
    ),
  })
  .superRefine((env, ctx) => {
    if (Boolean(env.RESEND_API_KEY) !== Boolean(env.EMAIL_FROM)) {
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: "RESEND_API_KEY and EMAIL_FROM must be set together",
      });
    }
  });

/** Where contact-page messages go: StyleUp's own inbox unless set otherwise. */
export const contactEnvSchema = z.object({
  CONTACT_INBOX_EMAIL: z.preprocess(
    emptyToUndefined,
    z.email().max(254).default("styleuptech@gmail.com"),
  ),
});

export const storageEnvSchema = z.object({
  R2_ACCOUNT_ID: z.string().regex(/^[a-z0-9]+$/i, "must be alphanumeric"),
  R2_JURISDICTION: r2JurisdictionSchema,
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET_NAME: z.string().min(3),
  R2_PUBLIC_BASE_URL: optional(z.url({ protocol: /^https$/ })),
});

const mediaLimit = (maximum: number) =>
  z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().max(maximum).default(maximum),
  );

export const mediaEnvSchema = z.object({
  MEDIA_MAX_UPLOAD_BYTES: mediaLimit(5_000_000),
  MEDIA_MAX_DIMENSION: mediaLimit(1920),
  MEDIA_PRO_DAILY_UPLOADS: mediaLimit(20),
  MEDIA_CLIENT_DAILY_UPLOADS: mediaLimit(10),
  MEDIA_PRO_STORAGE_BYTES: mediaLimit(100_000_000),
  MEDIA_CLIENT_STORAGE_BYTES: mediaLimit(25_000_000),
  MEDIA_GLOBAL_STORAGE_BYTES: mediaLimit(8_000_000_000),
  MEDIA_MONTHLY_CLASS_A: mediaLimit(800_000),
  MEDIA_MONTHLY_CLASS_B: mediaLimit(8_000_000),
  MEDIA_UPLOAD_TTL_SECONDS: mediaLimit(300),
});

const bookingSetting = (min: number, max: number, fallback: number) =>
  z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(min).max(max).default(fallback),
  );

export const bookingEnvSchema = z.object({
  BOOKING_HORIZON_DAYS: bookingSetting(1, 90, 30),
  BOOKING_SLOT_MINUTES: bookingSetting(5, 60, 15),
  BOOKING_MIN_NOTICE_MINUTES: bookingSetting(0, 1440, 30),
  BOOKING_PENDING_EXPIRY_HOURS: bookingSetting(1, 72, 24),
});

export class EnvValidationError extends Error {
  constructor(problems: string[]) {
    super(`Invalid environment configuration:\n  ${problems.join("\n  ")}`);
    this.name = "EnvValidationError";
  }
}

/** Reports variable names and rules only, never the offending values. */
export function parseEnv<T extends z.ZodType>(
  schema: T,
  source: Record<string, string | undefined>,
): z.output<T> {
  const result = schema.safeParse(source);
  if (!result.success) {
    throw new EnvValidationError(
      result.error.issues.map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`,
      ),
    );
  }
  return result.data;
}
