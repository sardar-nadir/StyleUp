import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  buildPage,
  decodeCursor,
  DEFAULT_PAGE_SIZE,
  encodeCursor,
  MAX_PAGE_SIZE,
  paginationQuerySchema,
  parseSort,
} from "@/server/http/pagination";
import { BadRequestError, ValidationError } from "@/shared/errors";

describe("pagination query", () => {
  it("defaults and bounds the limit", () => {
    expect(paginationQuerySchema.parse({}).limit).toBe(DEFAULT_PAGE_SIZE);
    expect(paginationQuerySchema.parse({ limit: "10" }).limit).toBe(10);
    expect(paginationQuerySchema.safeParse({ limit: "0" }).success).toBe(false);
    expect(
      paginationQuerySchema.safeParse({ limit: String(MAX_PAGE_SIZE + 1) })
        .success,
    ).toBe(false);
  });
});

describe("cursors", () => {
  const schema = z.tuple([z.string(), z.string()]);

  it("round-trips a keyset position", () => {
    const cursor = encodeCursor(["2026-01-01T00:00:00.000Z", "abc"]);
    expect(decodeCursor(cursor, schema)).toEqual([
      "2026-01-01T00:00:00.000Z",
      "abc",
    ]);
  });

  it.each([
    "not-base64-json!!",
    encodeCursor([1, 2]),
    encodeCursor(["only-one"]),
  ])("rejects a tampered or malformed cursor (%s)", (cursor) => {
    expect(() => decodeCursor(cursor, schema)).toThrow(BadRequestError);
  });
});

describe("buildPage", () => {
  it("uses the extra row to detect a next page", () => {
    const page = buildPage([1, 2, 3], 2, (n) => `c${n}`);
    expect(page).toEqual({ items: [1, 2], nextCursor: "c2" });
  });

  it("has no cursor on the last page", () => {
    expect(buildPage([1, 2], 2, (n) => `c${n}`)).toEqual({
      items: [1, 2],
      nextCursor: null,
    });
    expect(buildPage([], 2, (n) => `c${n}`).nextCursor).toBeNull();
  });
});

describe("parseSort", () => {
  const allowed = ["name", "createdAt"] as const;
  const fallback = [{ field: "createdAt", direction: "desc" }] as const;

  it("parses ascending and descending fields", () => {
    expect(parseSort("name,-createdAt", allowed, [...fallback])).toEqual([
      { field: "name", direction: "asc" },
      { field: "createdAt", direction: "desc" },
    ]);
  });

  it("uses the fallback when absent", () => {
    expect(parseSort(undefined, allowed, [...fallback])).toEqual([...fallback]);
  });

  it("rejects fields outside the allow-list", () => {
    expect(() => parseSort("password", allowed, [...fallback])).toThrow(
      ValidationError,
    );
    expect(() => parseSort("name,-email", allowed, [...fallback])).toThrow(
      ValidationError,
    );
  });
});
