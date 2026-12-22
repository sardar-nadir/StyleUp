import { z } from "zod";

import {
  GLOW_ID_PATTERN,
  isClaimableGlowId,
  normalizeGlowId,
} from "./glow-id.policy";

/** A GlowID or professional slug from a URL. Lowercased: lookups are case-insensitive. */
export const identifierParamSchema = z.strictObject({
  identifier: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9_-]*$/, "Invalid identifier"),
});

export const glowIdSchema = z.string().regex(GLOW_ID_PATTERN);

export const requestedGlowIdSchema = z
  .string()
  .max(80)
  .transform(normalizeGlowId)
  .refine(
    isClaimableGlowId,
    "Use an unreserved GlowID with 4–32 letters, digits, underscores or hyphens, starting with a letter or digit.",
  );

export const glowIdAvailabilityQuery = z.strictObject({
  handle: requestedGlowIdSchema,
});
