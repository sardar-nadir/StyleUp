import { DrizzleQueryError } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { classifyDbError } from "@/infrastructure/db/errors";

const pgError = (code: string, constraint?: string) =>
  Object.assign(new Error("driver message"), { code, constraint });

describe("classifyDbError", () => {
  it.each([
    ["23505", "unique_violation"],
    ["23503", "foreign_key_violation"],
    ["23514", "check_violation"],
    ["23502", "not_null_violation"],
    ["23P01", "exclusion_violation"],
    ["23001", "restrict_violation"],
    ["40001", "serialization_failure"],
    ["40P01", "deadlock"],
  ])("maps SQLSTATE %s to %s", (code, kind) => {
    expect(classifyDbError(pgError(code)).kind).toBe(kind);
  });

  it("finds the driver error inside Drizzle's wrapper and keeps the constraint", () => {
    const wrapped = new DrizzleQueryError(
      "insert into bookings ...",
      [],
      pgError("23P01", "bookings_no_overlap"),
    );

    expect(classifyDbError(wrapped)).toEqual({
      kind: "exclusion_violation",
      constraint: "bookings_no_overlap",
    });
  });

  it("returns unknown for everything else", () => {
    expect(classifyDbError(new Error("boom")).kind).toBe("unknown");
    expect(classifyDbError("not an error").kind).toBe("unknown");
    expect(classifyDbError(pgError("XX000")).kind).toBe("unknown");
  });
});
