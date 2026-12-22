import type { AccountType } from "./styleup-api";

/** Matches the format enforced by the database. The API also checks reserved names. */
export const GLOW_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{3,31}$/;
export const GLOW_ID_HINT =
  "Use 4–32 letters, numbers, underscores or hyphens. Start with a letter or number.";

export function normalizeGlowId(value: string) {
  return value.trim().replace(/^@+/, "").toLowerCase();
}

export function signupHref(handle = "", role?: AccountType) {
  const params = new URLSearchParams();
  if (role) params.set("role", role.toLowerCase());
  const glowId = normalizeGlowId(handle);
  if (glowId) params.set("glowId", glowId);
  const query = params.toString();
  return query ? `/signup?${query}` : "/signup";
}
