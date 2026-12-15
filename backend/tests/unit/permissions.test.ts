import { describe, expect, it } from "vitest";

import {
  hasPermission,
  ROLE_PERMISSIONS,
  type Permission,
} from "@/modules/auth/permissions";
import { ROLES, type Role } from "@/modules/auth/roles";

const everyPermission = [
  ...new Set(Object.values(ROLE_PERMISSIONS).flat()),
] as Permission[];

describe("role permission matrix", () => {
  it("defines every role", () => {
    expect(Object.keys(ROLE_PERMISSIONS).sort()).toEqual([...ROLES].sort());
  });

  it.each<[Role, Permission, boolean]>([
    ["CLIENT", "client_profile.manage", true],
    ["CLIENT", "professional_profile.manage", false],
    ["CLIENT", "admin.users.disable", false],
    ["PROFESSIONAL", "professional_profile.manage", true],
    ["PROFESSIONAL", "client_profile.manage", false],
    ["PROFESSIONAL", "admin.users.read", false],
    ["ADMIN", "admin.users.disable", true],
    ["ADMIN", "admin.users.read", true],
    ["ADMIN", "client_profile.manage", false],
    ["ADMIN", "professional_profile.manage", false],
    ["ADMIN", "glowid.read", false],
  ])("%s / %s -> %s", (role, permission, expected) => {
    expect(hasPermission(role, permission)).toBe(expected);
  });

  it("gives every role account access and only admins the admin permissions", () => {
    for (const role of ROLES) {
      expect(hasPermission(role, "account.read")).toBe(true);
      expect(hasPermission(role, "account.update")).toBe(true);
    }
    for (const permission of everyPermission.filter((p) =>
      p.startsWith("admin."),
    )) {
      expect(ROLES.filter((r) => hasPermission(r, permission))).toEqual([
        "ADMIN",
      ]);
    }
  });

  it("keeps the two public roles' profile permissions disjoint", () => {
    const client = ROLE_PERMISSIONS.CLIENT.filter((p) => p.includes("profile"));
    const pro = ROLE_PERMISSIONS.PROFESSIONAL.filter((p) =>
      p.includes("profile"),
    );
    expect(
      client.filter((p) => (pro as readonly string[]).includes(p)),
    ).toEqual([]);
  });
});
