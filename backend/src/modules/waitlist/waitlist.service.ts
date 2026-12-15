import "server-only";

import { getDb } from "@/infrastructure/db/client";
import { ForbiddenError } from "@/shared/errors";

import type { AuthUser } from "@/modules/auth/authorization";
import {
  getWorldRow,
  requireWorldCapability,
} from "@/modules/worlds/worlds.service";

import type { WaitlistEntryDto } from "./waitlist.dto";
import {
  deleteEntry,
  findEntry,
  insertWaitlistEntry,
  listEntries,
  type WaitlistType,
} from "./waitlist.repository";

/** The side of the waitlist is a fact about the account, not a request field. */
function participantTypeOf(user: AuthUser): WaitlistType {
  if (user.role === "CLIENT") return "client";
  if (user.role === "PROFESSIONAL") return "professional";
  throw new ForbiddenError();
}

const toDto = (row: {
  slug: string;
  name: string;
  participantType: WaitlistType;
  joinedAt: Date;
}): WaitlistEntryDto => ({
  world: { slug: row.slug, name: row.name },
  participantType: row.participantType,
  joinedAt: row.joinedAt.toISOString(),
});

/**
 * Joins the caller to a world's waitlist. Idempotent and safe under concurrency
 * (the unique key settles races): `created` is true for exactly one caller.
 */
export async function joinWaitlist(
  user: AuthUser,
  slug: string,
): Promise<{ entry: WaitlistEntryDto; created: boolean }> {
  const participantType = participantTypeOf(user);
  const db = getDb();
  const world = await requireWorldCapability(slug, "waitlist", db);
  const key = { worldId: world.id, userId: user.id, participantType };
  const created = await insertWaitlistEntry(db, key);
  const row = await findEntry(db, key);
  if (!row) throw new ForbiddenError(); // withdrawn between the two statements
  return { entry: toDto(row), created };
}

/** Always allowed, even after the world stops accepting sign-ups. Idempotent. */
export async function leaveWaitlist(
  user: AuthUser,
  slug: string,
): Promise<{ withdrawn: boolean }> {
  const participantType = participantTypeOf(user);
  const db = getDb();
  const world = await getWorldRow(slug, db);
  return {
    withdrawn: await deleteEntry(db, {
      worldId: world.id,
      userId: user.id,
      participantType,
    }),
  };
}

export async function listMyWaitlist(
  user: AuthUser,
): Promise<WaitlistEntryDto[]> {
  participantTypeOf(user);
  return (await listEntries(getDb(), user.id)).map(toDto);
}
