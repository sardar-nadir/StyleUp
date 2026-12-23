/** The portrait frame every profile photo is shown in (width / height). */
export const PORTRAIT_ASPECT = 230 / 302;
export const MAX_ZOOM = 3;

export type Photo = { file: Blob; url: string; width: number; height: number };
/** Zoom (1 fills the frame) and the frame centre, as fractions of the photo. */
export type Crop = { zoom: number; x: number; y: number };
export const CENTERED: Crop = { zoom: 1, x: 0.5, y: 0.5 };

/** How many frame widths and heights the drawn photo spans. */
function coverage(photo: Photo, zoom: number) {
  const ratio = photo.width / photo.height;
  return ratio >= PORTRAIT_ASPECT
    ? { x: (ratio / PORTRAIT_ASPECT) * zoom, y: zoom }
    : { x: zoom, y: (PORTRAIT_ASPECT / ratio) * zoom };
}

/** Keeps the zoom in range and the frame fully covered by the photo. */
export function clampCrop(photo: Photo, crop: Crop): Crop {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, crop.zoom));
  const span = coverage(photo, zoom);
  const within = (value: number, half: number) =>
    Math.min(1 - half, Math.max(half, value));
  return {
    zoom,
    x: within(crop.x, 0.5 / span.x),
    y: within(crop.y, 0.5 / span.y),
  };
}

/** Where to draw the photo in a frame of the given width, in CSS pixels. */
export function placement(photo: Photo, crop: Crop, frameWidth: number) {
  const span = coverage(photo, crop.zoom);
  const width = frameWidth * span.x;
  const height = (frameWidth / PORTRAIT_ASPECT) * span.y;
  return {
    width,
    height,
    left: frameWidth / 2 - crop.x * width,
    top: frameWidth / PORTRAIT_ASPECT / 2 - crop.y * height,
  };
}

/** The framed area as fractions of the photo, for the upload. */
export function cropArea(photo: Photo, crop: Crop) {
  const span = coverage(photo, crop.zoom);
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
