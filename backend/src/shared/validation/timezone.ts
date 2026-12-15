import { z } from "zod";

/** Canonical IANA name (for example "Europe/London"), or a validation error. */
export const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine((value) => !/^[+-]/.test(value), "Use a named IANA time zone")
  .transform((value, ctx) => {
    try {
      return new Intl.DateTimeFormat("en", {
        timeZone: value,
      }).resolvedOptions().timeZone;
    } catch {
      ctx.addIssue({ code: "custom", message: "Unknown time zone" });
      return z.NEVER;
    }
  });
