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
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field");

export type UpdateClientProfileInput = z.output<
  typeof updateClientProfileSchema
>;
