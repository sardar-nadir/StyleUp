import "server-only";

import { getDb } from "@/infrastructure/db/client";
import type { DbExecutor } from "@/infrastructure/db/types";
import { ConflictError, NotFoundError, ValidationError } from "@/shared/errors";

import type { WorldCapability, WorldDto } from "./worlds.dto";
import {
  findWorldBySlug,
  listWorlds,
  type WorldRow,
} from "./worlds.repository";

export function toWorldDto(row: WorldRow): WorldDto {
  return {
    slug: row.slug,
    name: row.name,
    description: row.description,
    sortOrder: row.sortOrder,
    capabilities: {
      booking: row.bookingEnabled,
      content: row.contentEnabled,
      waitlist: row.waitlistEnabled,
    },
  };
}

const FLAG = {
  booking: "bookingEnabled",
  content: "contentEnabled",
  waitlist: "waitlistEnabled",
} as const satisfies Record<WorldCapability, keyof WorldRow>;

const REFUSAL: Record<WorldCapability, string> = {
  booking: "Booking is not open in this Beauty World yet",
  content: "Publishing is not open in this Beauty World yet",
  waitlist: "This Beauty World is not accepting waitlist sign-ups",
};

export const worldHasCapability = (world: WorldRow, c: WorldCapability) =>
  world[FLAG[c]];

/** The world, or 404. */
export async function getWorldRow(
  slug: string,
  db: DbExecutor = getDb(),
): Promise<WorldRow> {
  const world = await findWorldBySlug(db, slug);
  if (!world) throw new NotFoundError();
  return world;
}

/**
 * Reusable capability check for booking, content and waitlist features. The flags
 * are data (`beauty_worlds`), never hardcoded, so opening a world is an operational
 * change. Throws 404 for an unknown world and 409 when the capability is off.
 */
export async function requireWorldCapability(
  slug: string,
  capability: WorldCapability,
  db: DbExecutor = getDb(),
): Promise<WorldRow> {
  const world = await getWorldRow(slug, db);
  if (!worldHasCapability(world, capability)) {
    throw new ConflictError(REFUSAL[capability]);
  }
  return world;
}

/** World ids for the slugs, in order. An unknown slug is a 422 on its index. */
export async function resolveWorldIds(
  slugs: string[],
  db: DbExecutor = getDb(),
): Promise<string[]> {
  const ids = new Map((await listWorlds(db)).map((w) => [w.slug, w.id]));
  return slugs.map((slug, index) => {
    const id = ids.get(slug);
    if (!id) {
      throw new ValidationError([
        { path: `worlds.${index}`, message: "Unknown Beauty World" },
      ]);
    }
    return id;
  });
}

export async function listWorldDtos(): Promise<WorldDto[]> {
  return (await listWorlds(getDb())).map(toWorldDto);
}

export async function getWorldDto(slug: string): Promise<WorldDto> {
  return toWorldDto(await getWorldRow(slug));
}
