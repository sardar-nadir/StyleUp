import { describe, expect, it } from "vitest";

import { publicRoleSchema } from "@/modules/auth/auth.schemas";
import { assertOwnership, assertRole } from "@/modules/auth/authorization";
import { ForbiddenError, NotFoundError } from "@/shared/errors";

const client = { id: "u1", role: "CLIENT", emailVerified: true } as const;
const admin = { id: "u2", role: "ADMIN", emailVerified: true } as const;

describe("authorization", () => {
  it("allows only the listed roles", () => {
    expect(() => assertRole(client, "CLIENT")).not.toThrow();
    expect(() => assertRole(client, "PROFESSIONAL")).toThrow(ForbiddenError);
  });

  it("gives access to owners only, including against admins", () => {
    expect(() => assertOwnership(client, "u1")).not.toThrow();
    expect(() => assertOwnership(client, "u9")).toThrow(NotFoundError);
    expect(() => assertOwnership(client, null)).toThrow(NotFoundError);
    expect(() => assertOwnership(admin, "u1")).toThrow(NotFoundError);
  });

  it("never accepts ADMIN as a public role", () => {
    expect(publicRoleSchema.safeParse("CLIENT").success).toBe(true);
    expect(publicRoleSchema.safeParse("PROFESSIONAL").success).toBe(true);
    expect(publicRoleSchema.safeParse("ADMIN").success).toBe(false);
  });
});
