import { z } from "zod";

import { identifierParamSchema } from "@/modules/glow-id/glow-id.schemas";
import { worldParamSchema } from "@/modules/worlds/worlds.schemas";
import { paginationQuerySchema } from "@/server/http/pagination";
import { multiLineOrNull, singleLine } from "@/shared/validation/text";

const ids = z
  .array(z.uuid().transform((id) => id.toLowerCase()))
  .max(10)
  .refine(
    (items) => new Set(items).size === items.length,
    "Provide unique IDs",
  );

/** How the first photo is framed in its GlowFeed thumbnail. */
const coverCrop = z
  .strictObject({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    zoom: z.number().min(1).max(3),
  })
  .nullable();

const fields = {
  title: singleLine(120),
  description: multiLineOrNull(2000).optional(),
  visibility: z.enum(["public", "unlisted"]),
  mediaIds: ids,
  coverCrop: coverCrop.optional(),
  serviceIds: ids,
};

export const createLookSchema = z.strictObject({
  ...fields,
  world: worldParamSchema.shape.slug,
  visibility: fields.visibility.default("public"),
  mediaIds: ids.default([]),
  serviceIds: ids.default([]),
});

export const updateLookSchema = z
  .strictObject({
    ...fields,
    status: z.enum(["draft", "published"]),
  })
  .partial()
  .refine(
    (input) => Object.keys(input).length > 0,
    "Provide at least one field",
  );

export const lookIdParams = z.strictObject({ lookId: z.uuid() });
export const lookIdentifierParams = z.strictObject({
  lookId: z.union([z.uuid(), z.string().regex(/^[A-Za-z0-9_-]{8,32}$/)]),
});
export const lookPageSchema = paginationQuerySchema.strict();
export const feedQuerySchema = lookPageSchema.extend({
  world: worldParamSchema.shape.slug.optional(),
  professional: identifierParamSchema.shape.identifier.optional(),
});
export type CreateLookInput = z.output<typeof createLookSchema>;
export type UpdateLookInput = z.output<typeof updateLookSchema>;
export type LookPageQuery = z.output<typeof lookPageSchema>;
export type FeedQuery = z.output<typeof feedQuerySchema>;
