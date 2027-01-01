import "server-only";

import { desc, sql } from "drizzle-orm";

import { getDb } from "@/infrastructure/db/client";
import { contactMessages } from "@/infrastructure/db/schema";
import type { ContactMessage } from "./contact.schemas";

export async function saveContactMessage(input: ContactMessage) {
  const { topic, role, message, name, email } = input;
  await getDb()
    .insert(contactMessages)
    .values({ topic, role, message, name, email });
}

export function listContactMessages(limit: number, cursor?: [string, string]) {
  return getDb()
    .select()
    .from(contactMessages)
    .where(
      cursor
        ? sql`(${contactMessages.createdAt}, ${contactMessages.id}) < (${cursor[0]}::timestamptz, ${cursor[1]}::uuid)`
        : undefined,
    )
    .orderBy(desc(contactMessages.createdAt), desc(contactMessages.id))
    .limit(limit + 1);
}
