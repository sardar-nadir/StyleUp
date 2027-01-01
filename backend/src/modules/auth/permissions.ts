import type { Role } from "./roles";

/**
 * One place that says what each role may do. Handlers ask for a permission, not
 * a role, so adding a role or moving a capability is a one-line change here.
 * Ownership ("only my own record") is a separate check: `assertOwnership`.
 */
export const ROLE_PERMISSIONS = {
  CLIENT: [
    "account.read",
    "account.update",
    "notifications.read",
    "glowid.read",
    "client_profile.manage",
    "bookings.create",
    "bookings.manage",
    "waitlist.manage",
    "media.manage",
  ],
  PROFESSIONAL: [
    "account.read",
    "account.update",
    "notifications.read",
    "glowid.read",
    "professional_profile.manage",
    "bookings.manage",
    "looks.manage",
    "waitlist.manage",
    "media.manage",
  ],
  ADMIN: [
    "account.read",
    "account.update",
    "admin.users.read",
    "admin.waitlist.read",
    "admin.users.disable",
    "admin.contact.read",
    "admin.notifications.manage",
  ],
} as const satisfies Record<Role, readonly string[]>;

export type Permission = (typeof ROLE_PERMISSIONS)[Role][number];

export function hasPermission(role: Role, permission: Permission): boolean {
  return (ROLE_PERMISSIONS[role] as readonly string[]).includes(permission);
}
