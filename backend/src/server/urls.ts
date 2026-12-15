import "server-only";

import { getAppEnv } from "@/config/env/server";

/**
 * Canonical public links, built from the configured public origin
 * (BETTER_AUTH_URL: the frontend's address). Nothing is hardcoded, so links are
 * correct in every environment. The paths are frontend routes.
 */
export function publicProfileUrl(glowId: string): string {
  return new URL(
    `/glowid/${encodeURIComponent(glowId)}`,
    new URL(getAppEnv().BETTER_AUTH_URL).origin,
  ).toString();
}

export function professionalSlugUrl(slug: string): string {
  return new URL(
    `/p/${encodeURIComponent(slug)}`,
    new URL(getAppEnv().BETTER_AUTH_URL).origin,
  ).toString();
}

export function publicLookPath(publicId: string): string {
  return `/api/v1/looks/${encodeURIComponent(publicId)}`;
}

export function publicLookUrl(publicId: string): string {
  return new URL(
    publicLookPath(publicId),
    new URL(getAppEnv().BETTER_AUTH_URL).origin,
  ).toString();
}

export function bookingEntryUrl(
  identifier: string,
  serviceId: string,
  look = false,
): string {
  const resource = encodeURIComponent(identifier);
  const service = encodeURIComponent(serviceId);
  const path = look
    ? `/api/v1/looks/${resource}/booking/${service}`
    : `/api/v1/professionals/${resource}/services/${service}/booking`;
  return new URL(path, getAppEnv().BETTER_AUTH_URL).toString();
}
