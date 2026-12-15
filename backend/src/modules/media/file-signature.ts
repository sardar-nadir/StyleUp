import "server-only";

import type { MediaType } from "./upload-policy";

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  signature.every((byte, index) => bytes[offset + index] === byte);

const matchers: Record<MediaType, (bytes: Uint8Array) => boolean> = {
  "image/jpeg": (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  "image/png": (b) =>
    startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  "image/webp": (b) =>
    startsWith(b, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(b, [0x57, 0x45, 0x42, 0x50], 8),
};

export function matchesFileSignature(
  bytes: Uint8Array,
  contentType: MediaType,
): boolean {
  return matchers[contentType]?.(bytes) ?? false;
}
