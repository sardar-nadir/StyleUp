// Shared input policy. Storage keys are generated server-side.
import { z } from "zod";

export const MEDIA_TYPES = {
  "image/jpeg": { extension: "jpg" },
  "image/png": { extension: "png" },
  "image/webp": { extension: "webp" },
} as const;

export type MediaType = keyof typeof MEDIA_TYPES;
export const MAX_UPLOAD_BYTES = 5_000_000;

export const uploadRequestSchema = z.strictObject({
  contentType: z.enum(Object.keys(MEDIA_TYPES) as [MediaType, ...MediaType[]]),
  sizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES),
  purpose: z.enum(["portfolio", "appointment_reference", "profile_photo"]),
  visibility: z.enum(["private", "public"]).default("private"),
});

export const mediaIdParams = z.strictObject({ mediaId: z.uuid() });
export type UploadRequest = z.output<typeof uploadRequestSchema>;

export function createObjectKey(ownerId: string, contentType: MediaType) {
  if (!/^[A-Za-z0-9_-]+$/.test(ownerId)) {
    throw new Error("Invalid owner ID for object key");
  }
  return `media/verified/${ownerId}/${crypto.randomUUID()}.${MEDIA_TYPES[contentType].extension}`;
}

export function stagingKey(key: string) {
  return "media/staging/" + key.slice("media/verified/".length);
}
