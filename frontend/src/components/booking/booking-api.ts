import type { PublicLook } from "@/components/glowfeed/feed-api";
import { request, RequestError, write } from "@/lib/styleup-api";

/** Public professional profile, `GET /api/v1/professionals/{identifier}`. */
export type ProfessionalService = {
  id: string;
  name: string;
  description: string | null;
  world: { slug: string; name: string };
  priceMinor: number;
  currency: string;
  durationMinutes: number;
  booking: {
    eligible: boolean;
    entryUrl: string | null;
    nextAvailableAt: string | null;
  };
};

export type PublicLocation = {
  id: string;
  label: string;
  city: string;
  region?: string | null;
  countryCode: string;
  isPrimary?: boolean;
  addressLine1?: string | null;
  addressLine2?: string | null;
  postalCode?: string | null;
};

/**
 * The name of the place kept for a professional who travels to their clients.
 * It has a city but no street address; the client gives theirs with a request.
 */
export const COMES_TO_YOU = "Comes to you";

export type Professional = {
  glowId: string;
  slug: string;
  displayName: string;
  /** The professional's photo; absent from older backends. */
  avatar?: { accessUrl: string } | null;
  shareUrl?: string;
  bio: string | null;
  businessName: string | null;
  websiteUrl: string | null;
  timezone: string;
  worlds: { slug: string; name: string; bookingEnabled: boolean }[];
  locations: PublicLocation[];
  services: ProfessionalService[];
  portfolio: { url: string; items: PublicLook[]; nextCursor?: string | null };
  booking: { ready: boolean; nextAvailableAt: string | null };
  /** Present only in the owner's own preview. */
  preview?: { isPublic: boolean };
};

/** A booking entry: the server's current price, duration and locations. */
export type BookingEntry = {
  serviceId: string;
  lookPublicId: string | null;
  professional: {
    glowId: string;
    slug: string;
    displayName: string;
    timezone: string;
  };
  world: string;
  name: string;
  durationMinutes: number;
  priceMinor: number;
  currency: string;
  locations: PublicLocation[];
  nextAvailableAt: string | null;
};

export type Slot = {
  serviceId: string;
  locationId: string;
  startsAt: string;
  endsAt: string;
};

export type BookingStatus =
  "pending" | "confirmed" | "cancelled" | "completed" | "no_show";

export type Booking = {
  id: string;
  status: BookingStatus;
  professional: { glowId: string; slug: string; displayName: string } | null;
  /** The booking client's public identity; absent from older backends. */
  client?: { glowId: string; displayName: string } | null;
  clientUserId?: string;
  service: {
    id: string;
    name: string;
    durationMinutes: number;
    priceMinor: number;
    currency: string;
  };
  location:
    | (PublicLocation & { timezone?: string })
    | { id: string; timezone?: string; label?: undefined; city?: undefined }
    | null;
  startsAt: string;
  endsAt: string;
  lookId: string | null;
  pendingExpiresAt: string | null;
  clientNote: string | null;
  cancellationReason: string | null;
  cancelledAt: string | null;
  cancelledByUserId?: string | null;
};

export type BookingReference = {
  mediaId: string;
  position: number;
  lookId: string | null;
  lookTitle: string | null;
  accessUrl: string;
};

export type BookingDetail = Booking & {
  references: BookingReference[];
  history: {
    fromStatus: BookingStatus | null;
    toStatus: BookingStatus;
    changedByUserId?: string | null;
    reason?: string | null;
    createdAt?: string;
  }[];
};

const id = encodeURIComponent;

export async function getProfessional(
  identifier: string,
  signal?: AbortSignal,
) {
  const { data } = await request<{ data: Professional }>(
    `/api/v1/professionals/${id(identifier)}`,
    { signal },
  );
  return data;
}

/** The signed-in owner's own page as clients would see it, even while hidden. */
export async function getProfessionalPreview(signal?: AbortSignal) {
  const { data } = await request<{ data: Professional }>(
    "/api/v1/professionals/me/preview",
    { signal },
  );
  return data;
}

/** The professional's public Looks, newest first. */
export async function getPortfolio(identifier: string, signal?: AbortSignal) {
  const { data } = await request<{ data: PublicLook[] }>(
    `/api/v1/professionals/${id(identifier)}/portfolio?limit=12`,
    { signal },
  );
  return data;
}

/**
 * The server's booking entry for a service, or for a service through the Look
 * it is linked to. A Look entry fails unless the Look links that service.
 */
export async function getBookingEntry(
  identifier: string,
  serviceId: string,
  lookPublicId: string | undefined,
  signal?: AbortSignal,
) {
  const path = lookPublicId
    ? `/api/v1/looks/${id(lookPublicId)}/booking/${id(serviceId)}`
    : `/api/v1/professionals/${id(identifier)}/services/${id(serviceId)}/booking`;
  const { data } = await request<{ data: BookingEntry }>(
    path as `/api/${string}`,
    { signal },
  );
  return data;
}

const SLOT_PAGE = 50;

/**
 * Every open start time between two instants, from the server's availability.
 * The API returns at most 50 at a time without a cursor, so a long day is read
 * again from just after the last start it returned.
 */
export async function getSlots(
  identifier: string,
  serviceId: string,
  locationId: string,
  from: number,
  to: number,
  { limit, signal }: { limit?: number; signal?: AbortSignal } = {},
) {
  const slots: Slot[] = [];
  let start = from;
  for (let page = 0; page < 6; page++) {
    const params = new URLSearchParams({
      from: new Date(start).toISOString(),
      to: new Date(to).toISOString(),
      locationId,
      limit: String(limit ?? SLOT_PAGE),
    });
    const { data } = await request<{ data: Slot[] }>(
      `/api/v1/professionals/${id(identifier)}/services/${id(serviceId)}/availability?${params}`,
      { signal },
    );
    slots.push(...data);
    if (limit || data.length < SLOT_PAGE) break;
    start = Date.parse(data[data.length - 1]!.startsAt) + 1000;
    if (start >= to) break;
  }
  return slots;
}

export type BookingRequest = {
  serviceId: string;
  locationId: string;
  startsAt: string;
  clientNote?: string;
  lookPublicId?: string;
  referenceLookPublicId?: string;
  referenceMediaIds: string[];
};

/** Requests an appointment. Retrying with the same key returns the same one. */
export async function createBooking(input: BookingRequest, key: string) {
  const { data } = await request<{ data: BookingDetail }>("/api/v1/bookings", {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": key },
    body: JSON.stringify(input),
  });
  return data;
}

export async function listBookings(
  query: Record<string, string>,
  signal?: AbortSignal,
) {
  return request<{
    data: Booking[];
    meta: { limit: number; nextCursor: string | null };
  }>(`/api/v1/bookings?${new URLSearchParams(query)}`, { signal });
}

export async function getBooking(bookingId: string, signal?: AbortSignal) {
  const { data } = await request<{ data: BookingDetail }>(
    `/api/v1/bookings/${id(bookingId)}`,
    { signal },
  );
  return data;
}

export async function cancelBooking(bookingId: string, reason?: string) {
  return changeBooking(bookingId, "cancel", { reason });
}

export type BookingAction = "confirm" | "cancel" | "complete" | "no-show";

/**
 * A status change the server allows for this participant, or a 409 if not now.
 * A cancel can name the status it was meant for, so declining a request never
 * cancels an appointment someone confirmed in the meantime.
 */
export async function changeBooking(
  bookingId: string,
  action: BookingAction,
  {
    reason,
    expectedStatus,
  }: { reason?: string; expectedStatus?: "pending" | "confirmed" } = {},
) {
  const body: { reason?: string; expectedStatus?: string } = {};
  if (action === "cancel" && reason?.trim()) body.reason = reason.trim();
  if (action === "cancel" && expectedStatus)
    body.expectedStatus = expectedStatus;
  const { data } = await write<{ data: BookingDetail }>(
    `/api/v1/bookings/${id(bookingId)}/${action}`,
    body,
  );
  return data;
}

export const BOOKING_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._-]{2,39}$/;

/** A pending request whose confirmation window has passed no longer holds the time. */
export function isExpired(booking: Booking, now = Date.now()) {
  return (
    booking.status === "pending" &&
    !!booking.pendingExpiresAt &&
    Date.parse(booking.pendingExpiresAt) <= now
  );
}

/** The server's reason for a request nobody confirmed in time. */
export const EXPIRED_REASON = "reservation_expired";

/** Who ended a cancelled booking: the client, the professional or the clock. */
export function cancelledBy(booking: Booking) {
  if (booking.status !== "cancelled") return null;
  if (booking.cancellationReason === EXPIRED_REASON) return "expiry" as const;
  if (!booking.cancelledByUserId || !booking.clientUserId) return null;
  return booking.cancelledByUserId === booking.clientUserId
    ? ("client" as const)
    : ("professional" as const);
}

/** A reason a person wrote, never the server's own code. */
export function writtenReason(booking: Booking) {
  return booking.cancellationReason === EXPIRED_REASON
    ? null
    : booking.cancellationReason;
}

export function statusLabel(booking: Booking, now = Date.now()) {
  if (isExpired(booking, now) || cancelledBy(booking) === "expiry")
    return "Request expired";
  switch (booking.status) {
    case "pending":
      return "Awaiting confirmation";
    case "confirmed":
      return "Confirmed";
    case "cancelled":
      return cancelledBy(booking) === "professional"
        ? `Cancelled by ${booking.professional?.displayName ?? "the professional"}`
        : "Cancelled";
    case "completed":
      return "Completed";
    case "no_show":
      return "Missed";
  }
}

/** Client copy for booking failures, keyed by the server's error. */
export function bookingProblem(error: unknown) {
  if (!(error instanceof RequestError)) return undefined;
  const message = error.serverMessage ?? "";
  if (error.status === 409 && /no longer available|too soon/i.test(message))
    return "slot" as const;
  if (error.status === 409 && /no longer bookable|horizon/i.test(message))
    return "service" as const;
  if (error.status === 404) return "service" as const;
  return undefined;
}
