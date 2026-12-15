/** Safe to import from client code: contains no secrets or server logic. */
export const ROLES = ["CLIENT", "PROFESSIONAL", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

/** The only roles a user may choose for themselves. */
export const PUBLIC_ROLES = ["CLIENT", "PROFESSIONAL"] as const;
export type PublicRole = (typeof PUBLIC_ROLES)[number];

export function isRole(value: unknown): value is Role {
  return (ROLES as readonly unknown[]).includes(value);
}

export function isPublicRole(value: unknown): value is PublicRole {
  return (PUBLIC_ROLES as readonly unknown[]).includes(value);
}
