import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireRole, requireUser } from "@/modules/auth/session";
import { ForbiddenError, UnauthorizedError } from "@/shared/errors";

const getSession = vi.hoisted(() => vi.fn());

vi.mock("@/modules/auth/auth", () => ({
  getAuth: () => ({ api: { getSession } }),
}));

const headers = new Headers();

describe("session guards", () => {
  beforeEach(() => getSession.mockReset());

  it("returns only the id and role", async () => {
    getSession.mockResolvedValue({
      user: {
        id: "u1",
        role: "CLIENT",
        status: "active",
        email: "test@example.com",
      },
    });

    await expect(requireUser(headers)).resolves.toEqual({
      id: "u1",
      role: "CLIENT",
      emailVerified: false,
    });
  });

  it.each([null, { user: { id: "u1", role: "SUPERUSER", status: "active" } }])(
    "fails closed for %j",
    async (session) => {
      getSession.mockResolvedValue(session);

      await expect(requireUser(headers)).rejects.toThrow(UnauthorizedError);
    },
  );

  it("treats disabled accounts as unauthenticated", async () => {
    getSession.mockResolvedValue({
      user: { id: "u1", role: "CLIENT", status: "disabled" },
    });

    await expect(requireUser(headers)).rejects.toThrow(UnauthorizedError);
  });

  it("enforces roles", async () => {
    getSession.mockResolvedValue({
      user: { id: "u1", role: "CLIENT", status: "active" },
    });

    await expect(requireRole(headers, "PROFESSIONAL")).rejects.toThrow(
      ForbiddenError,
    );
  });
});
