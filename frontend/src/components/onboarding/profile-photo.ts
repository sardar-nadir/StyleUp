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

/**
 * Re-encodes the photo as a JPEG of at most 1600px a side, so camera formats
 * such as HEIC and oversized files still fit the upload policy. The server
 * verifies and strips it again; this only makes the upload small and accepted.
 */
async function toJpeg(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("unreadable");
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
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
 * Uploads a private profile photo and sets it as the client's avatar:
 * authorize, PUT straight to storage, verify, then attach to the profile.
 */
export async function uploadProfilePhoto(file: Blob) {
  const image = await toJpeg(file);
  const { data } = await write<Authorized>("/api/v1/media/uploads", {
    contentType: image.type,
    sizeBytes: image.size,
    purpose: "profile_photo",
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
  await write("/api/v1/clients/me", { avatarMediaId: asset.data.id }, "PATCH");
}
