import { z } from "zod";

import { worldParamSchema } from "@/modules/worlds/worlds.schemas";
import { multiLineOrNull, singleLine } from "@/shared/validation/text";

const currencies = new Set(Intl.supportedValuesOf("currency"));

const fields = {
  name: singleLine(120),
  description: multiLineOrNull(1000).optional(),
  priceMinor: z.number().int().min(0).max(100_000_000),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .refine((value) => currencies.has(value), "Unknown ISO currency"),
  durationMinutes: z.number().int().min(5).max(720),
};

export const serviceIdParamSchema = z.strictObject({ serviceId: z.uuid() });
export const createServiceSchema = z.strictObject({
  ...fields,
  world: worldParamSchema.shape.slug,
});
export const updateServiceSchema = z
  .strictObject({ ...fields, isActive: z.boolean() })
  .partial()
  .refine(
    (input) => Object.keys(input).length > 0,
    "Provide at least one field",
  );

export type CreateServiceInput = z.output<typeof createServiceSchema>;
export type UpdateServiceInput = z.output<typeof updateServiceSchema>;
