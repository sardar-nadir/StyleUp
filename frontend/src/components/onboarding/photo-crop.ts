export const MAX_ZOOM = 3;

export type Size = { width: number; height: number };
export type Photo = Size & { file: Blob; url: string };
/** Zoom (1 fills the frame) and the frame centre, as fractions of the photo. */
export type Crop = { zoom: number; x: number; y: number };
export const CENTERED: Crop = { zoom: 1, x: 0.5, y: 0.5 };

/**
 * How many widths and heights of the frame the drawn photo spans. `frame` is
 * the frame's width over its height.
 */
function coverage(photo: Size, zoom: number, frame: number) {
  const ratio = photo.width / photo.height / frame;
  return ratio >= 1
    ? { x: ratio * zoom, y: zoom }
    : { x: zoom, y: zoom / ratio };
}

/** Keeps the zoom in range and the frame fully covered by the photo. */
export function clampCrop(photo: Size, crop: Crop, frame = 1): Crop {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, crop.zoom));
  const span = coverage(photo, zoom, frame);
  const within = (value: number, half: number) =>
    Math.min(1 - half, Math.max(half, value));
  return {
    zoom,
    x: within(crop.x, 0.5 / span.x),
    y: within(crop.y, 0.5 / span.y),
  };
}

/** Where to draw the photo in a frame of the given width, in CSS pixels. */
export function placement(
  photo: Size,
  crop: Crop,
  frameWidth: number,
  frame = 1,
) {
  const span = coverage(photo, crop.zoom, frame);
  const frameHeight = frameWidth / frame;
  const width = frameWidth * span.x;
  const height = frameHeight * span.y;
  return {
    width,
    height,
    left: frameWidth / 2 - crop.x * width,
    top: frameHeight / 2 - crop.y * height,
  };
}

/** The same placement as CSS, in percentages, for a frame of any size. */
export function placementCss(photo: Size, crop: Crop, frame: number) {
  const { x, y } = coverage(photo, crop.zoom, frame);
  const percent = (value: number) => `${(value * 100).toFixed(3)}%`;
  return `inset: auto; left: ${percent(0.5 - crop.x * x)}; top: ${percent(0.5 - crop.y * y)}; width: ${percent(x)}; height: ${percent(y)}; max-width: none;`;
}

/** The framed area as fractions of the photo, for the upload. */
export function cropArea(photo: Size, crop: Crop) {
  const span = coverage(photo, crop.zoom, 1);
  const width = 1 / span.x;
  const height = 1 / span.y;
  return { x: crop.x - width / 2, y: crop.y - height / 2, width, height };
}

/** Reads the photo's size; fails for formats this browser cannot show. */
export function loadPhoto(file: Blob): Promise<Photo> {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const image = document.createElement("img");
    image.onload = () =>
      resolve({
        file,
        url,
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("unreadable"));
    };
    image.src = url;
  });
}
