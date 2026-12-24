import { z } from "zod";

import {
  multiLineOrNull,
  singleLine,
  singleLineOrNull,
} from "@/shared/validation/text";
import { timezoneSchema } from "@/shared/validation/timezone";

const httpsUrlOrNull = z
  .string()
  .trim()
  .max(300)
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .refine((v) => {
    if (v === null) return true;
    try {
      const url = new URL(v);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Must be an https:// URL");

/** PATCH /professionals/me. `slug`, `userId` and verification state are not accepted. */
export const updateProfessionalProfileSchema = z
  .strictObject({
    displayName: singleLine(80),
    bio: multiLineOrNull(1000),
    businessName: singleLineOrNull(120),
    websiteUrl: httpsUrlOrNull,
    timezone: timezoneSchema,
    isPublic: z.boolean(),
    /** One of the caller's verified public portfolio images, or null to remove. */
    avatarMediaId: z.uuid().nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field");

export type UpdateProfessionalProfileInput = z.output<
  typeof updateProfessionalProfileSchema
>;

export const bookingScopeQuerySchema = z.strictObject({
  worldId: z.uuid().optional(),
  serviceId: z.uuid().optional(),
  locationId: z.uuid().optional(),
});
