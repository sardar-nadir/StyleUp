import type { AccountType } from "./styleup-api";

/** Matches the format enforced by the database. The API also checks reserved names. */
export const GLOW_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{2,29}$/;
export const GLOW_ID_MIN_LENGTH = 3;
export const GLOW_ID_MAX_LENGTH = 30;
export const GLOW_ID_HINT = `Use ${GLOW_ID_MIN_LENGTH}–${GLOW_ID_MAX_LENGTH} characters with letters, numbers, periods, underscores or hyphens`;
export const GLOW_ID_INVALID =
  "Start with a letter or number. Use only letters, numbers, periods, underscores or hyphens.";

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
