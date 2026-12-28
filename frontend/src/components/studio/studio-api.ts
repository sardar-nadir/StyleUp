import type { PublicLook } from "@/components/glowfeed/feed-api";
import { uploadImage, type Area } from "@/components/onboarding/profile-photo";
import { request, write } from "@/lib/styleup-api";

/** The professional's own studio, from the `/professionals/me/*` APIs. */

export type StepKey =
  | "profile_basics"
  | "email_verified"
  | "world_joined"
  | "service_added"
  | "location_added"
  | "working_hours_set"
  | "published";

export type RequirementKey =
  | "account_active"
  | "email_verified"
  | "profile_published"
  | "booking_world"
  | "active_location"
  | "active_service"
  | "working_hours";

export type StudioProfile = {
  glowId: string;
  slug: string;
  displayName: string;
  bio: string | null;
  businessName: string | null;
  websiteUrl: string | null;
  timezone: string;
  isPublic: boolean;
  shareUrl: string;
  slugUrl?: string;
  /** Absent until the backend with professional photos is deployed. */
  avatar?: { mediaId: string; accessUrl: string } | null;
};

export type Readiness = {
  canPublish: boolean;
  steps: { key: StepKey; done: boolean; requiredForPublish: boolean }[];
  booking: {
    ready: boolean;
    requirements: { key: RequirementKey; done: boolean }[];
  };
};

export type Location = {
  id: string;
  label: string;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string;
  region: string | null;
  postalCode: string | null;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
  isAddressPublic: boolean;
  isPrimary: boolean;
  isActive: boolean;
};

export type Service = {
  id: string;
  name: string;
  description: string | null;
  world: { slug: string; name: string };
  priceMinor: number;
  currency: string;
  durationMinutes: number;
  isActive: boolean;
};

export type Membership = {
  id: string;
  slug: string;
  name: string;
  capabilities: { booking: boolean; content: boolean };
};

export type Interval = {
  locationId: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
};

export type Exception = {
  id: string;
  locationId: string | null;
  date: string;
  type: "available" | "unavailable";
  timezone: string;
  startTime: string | null;
  endTime: string | null;
  reason: string | null;
};

export type OwnedLook = PublicLook & {
  id: string;
  status: "draft" | "published" | "archived";
  visibility: "public" | "unlisted";
  updatedAt: string;
  mediaIds: string[];
  serviceIds: string[];
};

type Page<T> = { data: T[]; meta: { nextCursor: string | null } };

const ME = "/api/v1/professionals/me";
const id = (value: string) => encodeURIComponent(value);

/** Reads every page of an owner list; these lists are small (≤ 10 locations, a menu). */
async function all<T>(path: string, signal?: AbortSignal, pages = 6) {
  const items: T[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < pages; page++) {
    const params = new URLSearchParams({ limit: "50" });
    if (cursor) params.set("cursor", cursor);
    const join = path.includes("?") ? "&" : "?";
    const body: Page<T> = await request<Page<T>>(
      `${path}${join}${params}` as `/api/${string}`,
      { signal },
    );
    items.push(...body.data);
    cursor = body.meta.nextCursor;
    if (!cursor) return { items, more: false };
  }
  return { items, more: true };
}

export async function getStudio(signal?: AbortSignal) {
  const { data } = await request<{ data: StudioProfile }>(ME, { signal });
  return data;
}

export async function getReadiness(signal?: AbortSignal) {
  const { data } = await request<{ data: Readiness }>(`${ME}/onboarding`, {
    signal,
  });
  return data;
}

export type ProfilePatch = Partial<
  Pick<
    StudioProfile,
    | "displayName"
    | "bio"
    | "businessName"
    | "websiteUrl"
    | "timezone"
    | "isPublic"
  > & { avatarMediaId: string | null }
>;

export async function updateStudio(patch: ProfilePatch) {
  const { data } = await write<{ data: StudioProfile }>(ME, patch, "PATCH");
  return data;
}

/** Uploads the framed photo as a public portfolio image and makes it the profile photo. */
export async function uploadStudioPhoto(file: Blob, area?: Area) {
  const { id: mediaId } = await uploadImage(file, "portfolio", area, "public");
  return updateStudio({ avatarMediaId: mediaId });
}

export async function getLocations(signal?: AbortSignal) {
  const { data } = await request<{ data: Location[] }>(`${ME}/locations`, {
    signal,
  });
  return data;
}

export type LocationFields = Partial<
  Pick<
    Location,
    | "label"
    | "addressLine1"
    | "addressLine2"
    | "city"
    | "region"
    | "postalCode"
    | "countryCode"
    | "latitude"
    | "longitude"
    | "isAddressPublic"
  >
> & { isPrimary?: true; isActive?: boolean };

export async function createLocation(fields: LocationFields) {
  const { data } = await write<{ data: Location }>(`${ME}/locations`, fields);
  return data;
}

export async function updateLocation(
  locationId: string,
  fields: LocationFields,
) {
  const { data } = await write<{ data: Location }>(
    `${ME}/locations/${id(locationId)}`,
    fields,
    "PATCH",
  );
  return data;
}

export async function deactivateLocation(locationId: string) {
  const { data } = await request<{ data: Location }>(
    `${ME}/locations/${id(locationId)}`,
    { method: "DELETE" },
  );
  return data;
}

export async function getMemberships(signal?: AbortSignal) {
  const { data } = await request<{ data: Membership[] }>(`${ME}/worlds`, {
    signal,
  });
  return data;
}

export async function joinWorld(world: string) {
  const { data } = await write<{ data: Membership }>(`${ME}/worlds`, { world });
  return data;
}

export async function getServices(signal?: AbortSignal) {
  return all<Service>(`${ME}/services`, signal);
}

export async function getService(serviceId: string, signal?: AbortSignal) {
  const { data } = await request<{ data: Service }>(
    `${ME}/services/${id(serviceId)}`,
    { signal },
  );
  return data;
}

export type ServiceFields = {
  name: string;
  description: string | null;
  priceMinor: number;
  currency: string;
  durationMinutes: number;
};

export async function createService(fields: ServiceFields & { world: string }) {
  const { data } = await write<{ data: Service }>(`${ME}/services`, fields);
  return data;
}

export async function updateService(
  serviceId: string,
  fields: Partial<ServiceFields> & { isActive?: boolean },
) {
  const { data } = await write<{ data: Service }>(
    `${ME}/services/${id(serviceId)}`,
    fields,
    "PATCH",
  );
  return data;
}

export async function getWorkingHours(signal?: AbortSignal) {
  const { data } = await request<{
    data: { timezone: string; intervals: Interval[] };
  }>(`${ME}/working-hours`, { signal });
  return data;
}

export async function replaceWorkingHours(intervals: Interval[]) {
  const { data } = await write<{
    data: { timezone: string; intervals: Interval[] };
  }>(`${ME}/working-hours`, { intervals }, "PUT");
  return data;
}

export async function getExceptions(from: string, signal?: AbortSignal) {
  return all<Exception>(
    `${ME}/availability-exceptions?from=${encodeURIComponent(from)}`,
    signal,
  );
}

export type ExceptionFields = {
  locationId: string | null;
  date: string;
  type: "available" | "unavailable";
  startAt: string | null;
  endAt: string | null;
  reason: string | null;
};

export async function createException(fields: ExceptionFields) {
  const { data } = await write<{ data: Exception }>(
    `${ME}/availability-exceptions`,
    fields,
  );
  return data;
}

export async function updateException(
  exceptionId: string,
  fields: Partial<ExceptionFields>,
) {
  const { data } = await write<{ data: Exception }>(
    `${ME}/availability-exceptions/${id(exceptionId)}`,
    fields,
    "PATCH",
  );
  return data;
}

export async function deleteException(exceptionId: string) {
  await request(`${ME}/availability-exceptions/${id(exceptionId)}`, {
    method: "DELETE",
  });
}

export async function getMyLooks(signal?: AbortSignal) {
  const { items, more } = await all<OwnedLook>(`${ME}/looks`, signal);
  // Newest first; archived Looks are history, not portfolio.
  return {
    items: items
      .filter((look) => look.status !== "archived")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    more,
  };
}

export async function getMyLook(lookId: string, signal?: AbortSignal) {
  const { data } = await request<{ data: OwnedLook }>(
    `/api/v1/looks/${id(lookId)}`,
    { signal },
  );
  return data;
}

export type LookFields = {
  title: string;
  description: string | null;
  mediaIds: string[];
  serviceIds: string[];
};

export async function createLook(fields: LookFields & { world: string }) {
  const { data } = await write<{ data: OwnedLook }>("/api/v1/looks", fields);
  return data;
}

export async function updateLook(
  lookId: string,
  fields: Partial<LookFields> & { status?: "draft" | "published" },
) {
  const { data } = await write<{ data: OwnedLook }>(
    `/api/v1/looks/${id(lookId)}`,
    fields,
    "PATCH",
  );
  return data;
}

export async function archiveLook(lookId: string) {
  await request(`/api/v1/looks/${id(lookId)}`, { method: "DELETE" });
}

export function uploadLookImage(file: Blob) {
  return uploadImage(file, "portfolio", undefined, "public");
}

/** Removes an uploaded image that never made it onto a Look. */
export async function discardImage(mediaId: string) {
  await request(`/api/v1/media/${id(mediaId)}`, { method: "DELETE" }).catch(
    () => undefined,
  );
}

export const LOOK_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
