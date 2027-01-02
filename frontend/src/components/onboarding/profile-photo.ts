import { errorMessage, request, RequestError, write } from "@/lib/styleup-api";

const MAX_SIDE = 1600;
const MAX_BYTES = 5_000_000;

type Authorized = {
  data: {
    asset: { id: string };
    upload: { method: "PUT"; url: string; headers: Record<string, string> };
  };
};
type Asset = { data: { id: string; status: string } };

type UploadOptions = {
  signal?: AbortSignal;
  /** How much has been sent, from 0 to 1. At 1 the server checks it. */
  onProgress?: (sent: number) => void;
};
/** Reasons that lie in the photo, not in the upload. */
const UNUSABLE = ["unreadable", "too-large", "rejected"];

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

/** Sends the file straight to storage. Unlike fetch, XHR reports progress. */
function put(
  { url, method, headers }: Authorized["data"]["upload"],
  body: Blob,
  { signal, onProgress }: UploadOptions,
) {
  return new Promise<number>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    // Storage failures are not StyleUp connection problems: report them as a
    // failed photo save, so the step shows its own message.
    const fail = () => reject(new Error("upload-failed"));
    xhr.open(method, url);
    for (const [name, value] of Object.entries(headers))
      xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => {
      // The rest is the server's answer; the caller reports the end.
      if (event.lengthComputable && event.loaded < event.total)
        onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => resolve(xhr.status);
    xhr.onerror = fail;
    xhr.onabort = fail;
    xhr.onloadend = () => signal?.removeEventListener("abort", abort);
    signal?.addEventListener("abort", abort);
    xhr.send(body);
  });
}

let turn: Promise<unknown> = Promise.resolve();

/**
 * Runs the server's photo work one at a time. Each check holds one of the
 * backend's few database connections while it decodes the image, so several at
 * once would hold up everyone else.
 */
function inTurn<T>(task: () => Promise<T>) {
  const result = turn.then(task);
  turn = result.catch(() => undefined);
  return result;
}

/** Deletes an uploaded image that was never saved with anything. */
export async function discardImage(mediaId: string) {
  await inTurn(() =>
    request(`/api/v1/media/${encodeURIComponent(mediaId)}`, {
      method: "DELETE",
    }),
  ).catch(() => undefined);
}

export function storageIsFull(error: unknown) {
  return (
    error instanceof RequestError &&
    error.serverMessage === "Media storage quota exceeded"
  );
}

/** Why a photo didn't upload, in one line, and whether trying again can help. */
export function uploadProblem(error: unknown) {
  if (error instanceof Error && UNUSABLE.includes(error.message))
    return {
      problem: "This photo can’t be used. Choose a JPG, PNG or WebP.",
      canRetry: false,
    };
  let problem = "A photo didn’t upload. Check your connection and try again.";
  if (storageIsFull(error))
    problem = "Your photo storage is full, so this photo can’t be added.";
  else if (error instanceof RequestError) {
    const wait = error.retryAfterSeconds ?? 0;
    // Minute limits answer with up to a minute; the daily one, until midnight UTC.
    if (error.status === 429 && wait > 60) {
      const hours = Math.ceil(wait / 3600);
      problem = `You’ve reached today’s photo upload limit. Try again in ${hours === 1 ? "an hour" : `${hours} hours`}.`;
    } else if (error.status === 429)
      problem = "Too many uploads at once. Try again in a minute.";
    else problem = errorMessage(error, problem);
  }
  return { problem, canRetry: true };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Uploads (part of) a photo: authorize, PUT straight to storage, then let the
 * server verify it. Client images are always private; a professional's
 * portfolio images are public. Returns the verified asset's id and the JPEG
 * that was sent. An upload that fails or is stopped leaves nothing behind.
 */
export async function uploadImage(
  file: Blob,
  purpose: "profile_photo" | "appointment_reference" | "portfolio",
  area: Area = WHOLE,
  visibility: "private" | "public" = "private",
  options: UploadOptions = {},
) {
  const { signal, onProgress } = options;
  const image = await toJpeg(file, area);
  signal?.throwIfAborted();
  const { data } = await write<Authorized>("/api/v1/media/uploads", {
    contentType: image.type,
    sizeBytes: image.size,
    purpose,
    visibility,
  });
  try {
    signal?.throwIfAborted();
    const status = await put(data.upload, image, options);
    // 412: an earlier attempt already stored it; completion can go ahead.
    if ((status < 200 || status > 299) && status !== 412)
      throw new Error("upload-failed");
    onProgress?.(1);
    const asset = await inTurn(() => {
      signal?.throwIfAborted();
      return complete(data.asset.id);
    });
    signal?.throwIfAborted();
    if (asset.data.status !== "verified") throw new Error("rejected");
    return { id: asset.data.id, image };
  } catch (error) {
    void discardImage(data.asset.id);
    throw error;
  }
}

/** Asks the server to verify an image that was sent to storage. */
async function complete(mediaId: string) {
  const path = `/api/v1/media/${encodeURIComponent(mediaId)}/complete` as const;
  try {
    return await write<Asset>(path, {});
  } catch (error) {
    // 409 means the upload has not arrived yet; give storage a moment.
    if (!(error instanceof RequestError && error.status === 409)) throw error;
    await wait(1500);
    return write<Asset>(path, {});
  }
}

/** Uploads the framed part of a photo and makes it the client's avatar. */
export async function uploadProfilePhoto(file: Blob, area: Area = WHOLE) {
  const { id, image } = await uploadImage(file, "profile_photo", area);
  await write("/api/v1/clients/me", { avatarMediaId: id }, "PATCH");
  return image;
}
