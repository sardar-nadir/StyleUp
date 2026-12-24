import { RequestError, write } from "@/lib/styleup-api";

const MAX_SIDE = 1600;
const MAX_BYTES = 5_000_000;

type Authorized = {
  data: {
    asset: { id: string };
    upload: { method: "PUT"; url: string; headers: Record<string, string> };
  };
};
type Asset = { data: { id: string; status: string } };

/** A part of the photo, as fractions of its width and height. */
export type Area = { x: number; y: number; width: number; height: number };
const WHOLE: Area = { x: 0, y: 0, width: 1, height: 1 };

/**
 * Re-encodes the framed part of the photo as a JPEG of at most 1600px a side,
 * so camera formats such as HEIC and oversized files still fit the upload
 * policy. The server verifies and strips it again; this only makes the upload
 * small and accepted.
 */
async function toJpeg(file: Blob, area: Area): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("unreadable");
  });
  const sx = Math.max(0, area.x * bitmap.width);
  const sy = Math.max(0, area.y * bitmap.height);
  const sw = Math.min(bitmap.width - sx, area.width * bitmap.width);
  const sh = Math.min(bitmap.height - sy, area.height * bitmap.height);
  const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  canvas
    .getContext("2d")
    ?.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.9, 0.8, 0.7]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  throw new Error("too-large");
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Uploads (part of) a photo: authorize, PUT straight to storage, then let the
 * server verify it. Client images are always private; a professional's
 * portfolio images are public. Returns the verified asset's id and the JPEG
 * that was sent.
 */
export async function uploadImage(
  file: Blob,
  purpose: "profile_photo" | "appointment_reference" | "portfolio",
  area: Area = WHOLE,
  visibility: "private" | "public" = "private",
) {
  const image = await toJpeg(file, area);
  const { data } = await write<Authorized>("/api/v1/media/uploads", {
    contentType: image.type,
    sizeBytes: image.size,
    purpose,
    visibility,
  });
  // Storage failures are not StyleUp connection problems: report them as a
  // failed photo save, so the step shows its own message.
  const put = await fetch(data.upload.url, {
    method: data.upload.method,
    headers: data.upload.headers,
    body: image,
    credentials: "omit",
  }).catch(() => {
    throw new Error("upload-failed");
  });
  // 412: an earlier attempt already stored it; completion can go ahead.
  if (!put.ok && put.status !== 412) throw new Error("upload-failed");

  const id = encodeURIComponent(data.asset.id);
  let asset: Asset | undefined;
  for (let attempt = 0; !asset; attempt++) {
    try {
      asset = await write<Asset>(`/api/v1/media/${id}/complete`, {});
    } catch (error) {
      // 409 means the upload has not arrived yet; give storage a moment.
      if (!(error instanceof RequestError && error.status === 409) || attempt)
        throw error;
      await wait(1500);
    }
  }
  if (asset.data.status !== "verified") throw new Error("rejected");
  return { id: asset.data.id, image };
}

/** A private image the client owns: a profile photo or appointment reference. */
export function uploadPrivateImage(
  file: Blob,
  purpose: "profile_photo" | "appointment_reference",
  area: Area = WHOLE,
) {
  return uploadImage(file, purpose, area);
}

/** Uploads the framed part of a photo and makes it the client's avatar. */
export async function uploadProfilePhoto(file: Blob, area: Area = WHOLE) {
  const { id, image } = await uploadPrivateImage(file, "profile_photo", area);
  await write("/api/v1/clients/me", { avatarMediaId: id }, "PATCH");
  return image;
}
