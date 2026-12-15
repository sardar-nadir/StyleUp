import { z } from "zod";

/** A world slug from a URL. Matches the `beauty_worlds_slug_format` check. */
export const worldParamSchema = z.strictObject({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9-]{1,30}$/, "Invalid world"),
});
