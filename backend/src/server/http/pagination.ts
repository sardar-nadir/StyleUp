import "server-only";

import { z } from "zod";

import { BadRequestError, ValidationError } from "@/shared/errors";

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

/** `?limit=20&cursor=...`. The limit is always bounded. */
export const paginationQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
  cursor: z.string().min(1).max(512).optional(),
});

/**
 * Cursors are keyset positions (e.g. [publishedAt, id]) encoded as base64url
 * JSON. They are opaque to clients and unsigned, so always re-validate them.
 */
export function encodeCursor(values: readonly (string | number)[]): string {
  return Buffer.from(JSON.stringify(values)).toString("base64url");
}

export function decodeCursor<T>(cursor: string, schema: z.ZodType<T>): T {
  try {
    const json: unknown = JSON.parse(
      Buffer.from(cursor, "base64url").toString("utf8"),
    );
    return schema.parse(json);
  } catch (cause) {
    throw new BadRequestError("Invalid cursor", { cause });
  }
}

/**
 * Turns "?limit" + 1 rows into a page: fetch `limit + 1` rows, and the extra
 * one tells you whether there is a next page without a COUNT query.
 */
export function buildPage<T>(
  rows: T[],
  limit: number,
  cursorOf: (row: T) => string,
): { items: T[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor: rows.length > limit && last ? cursorOf(last) : null,
  };
}

export interface SortSpec<F extends string> {
  field: F;
  direction: "asc" | "desc";
}

/**
 * `?sort=name,-createdAt` (a leading "-" means descending). Only allow-listed
 * fields are accepted, so a client can never sort by an unindexed or private column.
 */
export function parseSort<const F extends string>(
  raw: string | undefined,
  allowed: readonly F[],
  fallback: SortSpec<F>[],
): SortSpec<F>[] {
  if (!raw) return fallback;

  const specs = raw.split(",").map((part): SortSpec<F> | null => {
    const direction = part.startsWith("-") ? "desc" : "asc";
    const field = part.replace(/^-/, "");
    return (allowed as readonly string[]).includes(field)
      ? { field: field as F, direction }
      : null;
  });

  if (specs.length > 3 || specs.some((spec) => spec === null)) {
    throw new ValidationError([
      { path: "sort", message: `Sort by: ${allowed.join(", ")}` },
    ]);
  }
  return specs as SortSpec<F>[];
}
