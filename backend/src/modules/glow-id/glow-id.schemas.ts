import { z } from "zod";

import { GLOW_ID_PATTERN } from "./glow-id.generator";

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
