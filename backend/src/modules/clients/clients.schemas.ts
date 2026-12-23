import { z } from "zod";

import {
  multiLineOrNull,
  singleLine,
  singleLineOrNull,
} from "@/shared/validation/text";

/** PATCH /clients/me. Only these keys are accepted; anything else is a 422. */
export const updateClientProfileSchema = z
  .strictObject({
    displayName: singleLine(80),
    bio: multiLineOrNull(500),
    city: singleLineOrNull(80),
    isPublic: z.boolean(),
    /** A verified `profile_photo` upload of the caller's own, or null to clear. */
    avatarMediaId: z.uuid().nullable(),
    /** Replaces the followed worlds. Empty clears them. */
    worlds: z
      .array(z.string().regex(/^[a-z][a-z0-9-]{1,30}$/))
      .max(12)
      .refine((v) => new Set(v).size === v.length, "Worlds must be unique"),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field");

export type UpdateClientProfileInput = z.output<
  typeof updateClientProfileSchema
>;
