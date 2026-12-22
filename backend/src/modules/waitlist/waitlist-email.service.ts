import "server-only";

import { getDb } from "@/infrastructure/db/client";
import { requireWorldCapability } from "@/modules/worlds/worlds.service";
import {
  buildPage,
  decodeCursor,
  encodeCursor,
} from "@/server/http/pagination";

import {
  insertWaitlistEmail,
  listWaitlistEmails,
} from "./waitlist-email.repository";
import { waitlistEmailCursorSchema } from "./waitlist-email.schemas";

export async function joinEmailWaitlist(slug: string, email: string) {
  const db = getDb();
  const world = await requireWorldCapability(slug, "waitlist", db);
  await insertWaitlistEmail(db, world.id, email);
}

export async function getEmailWaitlist({
  limit,
  cursor,
}: {
  limit: number;
  cursor?: string;
}) {
  const position = cursor
    ? decodeCursor(cursor, waitlistEmailCursorSchema)
    : undefined;
  const rows = await listWaitlistEmails(
    getDb(),
    limit + 1,
    position && {
      time: new Date(position[0]),
      id: position[1],
    },
  );
  return buildPage(
    rows.map(({ joinedAt, ...row }) => ({
      ...row,
      joinedAt: joinedAt.toISOString(),
    })),
    limit,
    ({ joinedAt, id }) => encodeCursor([joinedAt, id]),
  );
}
