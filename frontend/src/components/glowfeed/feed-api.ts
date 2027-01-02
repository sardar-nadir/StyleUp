import { request } from "@/lib/styleup-api";
import { formatInZone } from "@/components/booking/booking-time";
import type { Crop } from "@/components/onboarding/photo-crop";

/** The public Look DTO from `GET /api/v1/feed` and `GET /api/v1/looks/{id}`. */
export type LookImage = {
  id: string;
  position: number;
  width: number | null;
  height: number | null;
  contentType: string;
  accessUrl: string;
};

export type LookService = {
  id: string;
  name: string;
  description: string | null;
  priceMinor: number;
  currency: string;
  durationMinutes: number;
  booking: {
    eligible: boolean;
    entryUrl: string | null;
    nextAvailableAt: string | null;
  };
};

export type LookOpening = {
  serviceId: string;
  locationId: string;
  startsAt: string;
  timezone: string;
};

export type PublicLook = {
  publicId: string;
  title: string;
  description: string | null;
  world: { slug: string; name: string };
  professional: {
    glowId: string;
    slug: string;
    displayName: string;
    profileImage?: { accessUrl: string } | null;
  };
  publishedAt: string | null;
  images: LookImage[];
  /** How the first photo is framed in its thumbnail; null if never set. */
  coverCrop?: Crop | null;
  services: LookService[];
  booking: {
    eligible: boolean;
    nextAvailableAt: string | null;
    upcomingSlots?: LookOpening[];
  };
};

export function lookBookingHref(
  lookId: string,
  serviceId: string,
  options?: { locationId: string; date: string; startsAt?: string },
) {
  const params = new URLSearchParams({ step: "time", service: serviceId });
  if (options) {
    params.set("location", options.locationId);
    params.set("date", options.date);
    if (options.startsAt) params.set("start", options.startsAt);
  }
  return `/looks/${encodeURIComponent(lookId)}?${params}`;
}

/** The Look's next opening, for a service that can be booked from it. */
export const nextOpening = (look: PublicLook) =>
  look.booking.upcomingSlots?.find((slot) =>
    look.services.some(
      ({ id, booking }) => id === slot.serviceId && booking.eligible,
    ),
  );

/** The MVP feed is Hair only. */
export const FEED_WORLD = "hair";
const PAGE_SIZE = 12;

export function getFeedPage(cursor?: string, signal?: AbortSignal) {
  const params = new URLSearchParams({
    world: FEED_WORLD,
    limit: String(PAGE_SIZE),
  });
  if (cursor) params.set("cursor", cursor);
  return request<{
    data: PublicLook[];
    meta: { limit: number; nextCursor: string | null };
  }>(`/api/v1/feed?${params}`, { signal });
}

/** Public Look IDs, as the backend's `looks.public_id` check defines them. */
export const LOOK_ID = /^[A-Za-z0-9_-]{8,32}$/;

export async function getLook(publicId: string, signal?: AbortSignal) {
  const { data } = await request<{ data: PublicLook }>(
    `/api/v1/looks/${encodeURIComponent(publicId)}`,
    { signal },
  );
  return data;
}

type Signed = { url: string; expires: number } | null;
const signed = new Map<string, Promise<Signed>>();
// Public media, and a booking's private references (checked against the session).
const MEDIA_PATH =
  /^\/api\/v1\/(media\/[\w-]+|bookings\/[\w-]+\/references\/[\w-]+)$/;
/** Refresh a little before the signed link runs out. */
const EARLY_MS = 30_000;

/**
 * Resolves an image's `accessUrl` to a short-lived signed link. Each link is
 * reused until it nears expiry, since every request is charged to the media
 * budget. Only same-origin media paths are requested.
 */
export function signedImageUrl(accessUrl: string): Promise<Signed> {
  if (!MEDIA_PATH.test(accessUrl)) return Promise.resolve(null);
  const cached = signed.get(accessUrl);
  if (cached) {
    return cached.then((value) =>
      value && value.expires - EARLY_MS > Date.now()
        ? value
        : (signed.delete(accessUrl), signedImageUrl(accessUrl)),
    );
  }
  const next = request<{
    data: { download: { url: string; expiresAt: string } | null };
  }>(accessUrl as `/api/${string}`).then(
    ({ data }) =>
      data.download
        ? {
            url: data.download.url,
            expires: Date.parse(data.download.expiresAt),
          }
        : null,
    (error) => {
      signed.delete(accessUrl);
      throw error;
    },
  );
  signed.set(accessUrl, next);
  return next;
}

/** Minor units to a localized price, using the currency's own decimals. */
export function formatPrice(minor: number, currency: string) {
  const format = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
  });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  const amount = minor / 10 ** digits;
  // Whole amounts read as $95, not $95.00.
  return Number.isInteger(amount)
    ? new Intl.NumberFormat(undefined, {
        style: "currency",
        currency,
        maximumFractionDigits: 0,
      }).format(amount)
    : format.format(amount);
}

export function formatOpening(iso: string) {
  return formatInZone(undefined, iso, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
