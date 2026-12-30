import { z } from "zod";

import { isClaimableGlowId, normalizeGlowId } from "./glow-id.policy";

/** A GlowID or professional slug from a URL. Lowercased: lookups are case-insensitive. */
export const identifierParamSchema = z.strictObject({
  identifier: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9._-]*$/, "Invalid identifier"),
});

/** Stored IDs can predate the new 30-character limit. */
export const storedGlowIdSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9._-]{2,31}$/);

export const requestedGlowIdSchema = z
  .string()
  .max(80)
  .transform(normalizeGlowId)
  .refine(
    isClaimableGlowId,
    "Use an unreserved GlowID with 3–30 letters, digits, periods, underscores or hyphens, starting with a letter or digit.",
  );

export const glowIdAvailabilityQuery = z.strictObject({
  handle: requestedGlowIdSchema,
});
