import { describe, expect, it, vi } from "vitest";

import { getDb } from "@/infrastructure/db/client";
import { getAuth } from "@/modules/auth/auth";

describe("lazy server factories", () => {
  // The URL points nowhere: constructing must not open a connection.
  it("builds one database client and one auth instance", () => {
    vi.stubEnv("DATABASE_URL", "postgres://localhost:1/not_a_real_db");
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("BETTER_AUTH_SECRET", "test-only-secret-".padEnd(32, "x"));

    expect(getDb()).toBe(getDb());
    expect(getAuth()).toBe(getAuth());
  });
});
