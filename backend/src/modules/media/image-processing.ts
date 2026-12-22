import "server-only";

import sharp from "sharp";

import { matchesFileSignature } from "./file-signature";
import type { MediaType } from "./upload-policy";

const FORMATS = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
} as const;
const MAX_INPUT_PIXELS = 32_000_000;

// Keep the shared libvips cache small for a long-running backend process.
sharp.cache({ memory: 16, files: 0, items: 50 });

export async function optimizeImage(
  bytes: Buffer,
  type: MediaType,
  maxDimension: number,
  maxBytes: number,
) {
  if (!matchesFileSignature(bytes, type)) return null;
  try {
    const image = sharp(bytes, {
      failOn: "warning",
      limitInputPixels: MAX_INPUT_PIXELS,
    }).timeout({ seconds: 4 });
    const { format, width, height, pages } = await image.metadata();
    if (
      format !== FORMATS[type] ||
      !width ||
      !height ||
      width * height > MAX_INPUT_PIXELS ||
      (pages ?? 1) > 1
    ) {
      return null;
    }
    const { data, info } = await image
      .rotate()
      .resize({
        width: maxDimension,
        height: maxDimension,
        fit: "inside",
        withoutEnlargement: true,
      })
      // Re-encoding discards source metadata and trailing payloads.
      .toFormat(FORMATS[type])
      .toBuffer({ resolveWithObject: true });
    return data.length > maxBytes ||
      info.width > maxDimension ||
      info.height > maxDimension
      ? null
      : { bytes: data, width: info.width, height: info.height };
  } catch {
    return null;
  }
}
