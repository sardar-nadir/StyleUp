/** Matches the lowercase constraint on glow_ids.glow_id. */
export const GLOW_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{2,29}$/;
export const GLOW_ID_MAX_LENGTH = 30;

const RESERVED = new Set([
  "about",
  "account",
  "admin",
  "administrator",
  "auth",
  "availability",
  "booking",
  "discover",
  "email-verified",
  "forgot-password",
  "glow-id",
  "glowid",
  "help",
  "login",
  "logout",
  "onboarding",
  "privacy",
  "professional",
  "professionals",
  "register",
  "reset-password",
  "root",
  "settings",
  "signup",
  "styleup",
  "support",
  "terms",
  "undefined",
  "null",
  "verify-email",
]);

export function normalizeGlowId(value: string) {
  return value.trim().replace(/^@+/, "").toLowerCase();
}

export function isClaimableGlowId(value: string) {
  return (
    GLOW_ID_PATTERN.test(value) &&
    !RESERVED.has(value) &&
    !value.startsWith("pro-")
  );
}
