/**
 * Photos already shown in this tab, kept as loaded images. Storage forbids the
 * browser from keeping private photos, so a new `<img>` downloads again every
 * time a page opens; a kept one is simply put back on the page. Held in memory
 * only, and emptied on signing out or when someone else signs in.
 */
const LIMIT = 80;
const MAX_AGE_MS = 30 * 60_000;

type Kept = { key: string; image: HTMLImageElement; at: number };
/** Oldest first. A photo shown twice on one page is here twice. */
let kept: Kept[] = [];
let version = 0;

const isFree = ({ image, at }: Kept) =>
  !image.isConnected && Date.now() - at < MAX_AGE_MS;

/** A loaded image that is not on the page now, ready to be put on it. */
export const takePhoto = (key: string) =>
  kept.find((photo) => photo.key === key && isFree(photo))?.image;

/** A second copy, for a photo whose link doesn't expire. */
export const copyPhoto = (key: string) =>
  kept.find((photo) => photo.key === key)?.image.cloneNode() as
    HTMLImageElement | undefined;

/** Whether this photo has been shown before. */
export const hasPhoto = (key: string) =>
  kept.some((photo) => photo.key === key && Date.now() - photo.at < MAX_AGE_MS);

/** Waits until `image` can be drawn, then keeps it. */
export async function keepPhoto(
  key: string,
  image: HTMLImageElement,
  asked = version,
) {
  await image.decode();
  // Drawn together with the page it is put on, not a moment later.
  image.decoding = "sync";
  if (asked === version)
    kept = [
      ...kept.filter(({ at }) => Date.now() - at < MAX_AGE_MS),
      { key, image, at: Date.now() },
    ].slice(-LIMIT);
  return image;
}

/** Loads a photo through its short-lived link; undefined when it has none. */
export async function loadPhoto(
  accessUrl: string,
  sign: (accessUrl: string) => Promise<{ url: string } | null>,
) {
  const asked = version;
  const signed = await sign(accessUrl);
  if (!signed) return;
  const image = new Image();
  image.src = signed.url;
  return keepPhoto(accessUrl, image, asked);
}

export function forgetPhotos() {
  kept = [];
  version += 1;
}
