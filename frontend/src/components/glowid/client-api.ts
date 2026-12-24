import type { Booking, Professional } from "@/components/booking/booking-api";
import type { Area } from "@/components/onboarding/profile-photo";
import { uploadProfilePhoto } from "@/components/onboarding/profile-photo";
import { request, write } from "@/lib/styleup-api";

/** The signed-in client's own profile, `GET /api/v1/clients/me`. */
export type ClientProfile = {
  glowId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  isPublic: boolean;
  shareUrl: string;
  /** Only the owner can open it; it is never part of the public page. */
  avatar: { mediaId: string; accessUrl: string } | null;
  worlds: string[];
};

/** Everything a stranger can see about a client who made their GlowID public. */
export type PublicClient = {
  type: "CLIENT";
  glowId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
};

export type ClientPatch = Partial<
  Pick<
    ClientProfile,
    "displayName" | "bio" | "city" | "isPublic" | "worlds"
  > & { avatarMediaId: string | null }
>;

export async function getClient(signal?: AbortSignal) {
  const { data } = await request<{ data: ClientProfile }>(
    "/api/v1/clients/me",
    { signal },
  );
  return data;
}

export async function updateClient(patch: ClientPatch) {
  const { data } = await write<{ data: ClientProfile }>(
    "/api/v1/clients/me",
    patch,
    "PATCH",
  );
  return data;
}

export async function uploadClientPhoto(file: Blob, area: Area) {
  await uploadProfilePhoto(file, area);
  return getClient();
}

/** Completed appointments, newest first. */
export function getHaircuts(cursor?: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ limit: "12" });
  if (cursor) query.set("cursor", cursor);
  return request<{ data: Booking[]; meta: { nextCursor: string | null } }>(
    `/api/v1/clients/me/history?${query}`,
    { signal },
  );
}

/** Whoever a GlowID belongs to. Unknown and private GlowIDs are both a 404. */
export async function getPublicGlowId(glowId: string, signal?: AbortSignal) {
  const { data } = await request<{
    data: PublicClient | (Professional & { type: "PROFESSIONAL" });
  }>(`/api/v1/glow-id/${encodeURIComponent(glowId)}`, { signal });
  return data;
}

export const shortUrl = (url: string) => url.replace(/^https?:\/\//, "");
