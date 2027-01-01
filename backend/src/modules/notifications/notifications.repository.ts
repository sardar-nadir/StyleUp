import "server-only";

import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";

import { getDb } from "@/infrastructure/db/client";
import {
  notifications,
  notificationRecipients,
  users,
} from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";

const fields = {
  id: notifications.id,
  title: notifications.title,
  message: notifications.message,
  createdAt: notifications.createdAt,
};
const recipientCount =
  sql`(select count(*) from ${notificationRecipients} where ${notificationRecipients.notificationId} = ${notifications.id})`.mapWith(
    Number,
  );

function before(cursor?: [string, string]) {
  return cursor
    ? sql`(${notifications.createdAt}, ${notifications.id}) < (${cursor[0]}::timestamptz, ${cursor[1]}::uuid)`
    : undefined;
}

export function listSentNotifications(
  limit: number,
  cursor?: [string, string],
) {
  return getDb()
    .select({ ...fields, recipientCount })
    .from(notifications)
    .where(before(cursor))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(limit + 1);
}

export function listMemberNotifications(
  userId: string,
  limit: number,
  cursor?: [string, string],
) {
  return getDb()
    .select(fields)
    .from(notifications)
    .innerJoin(
      notificationRecipients,
      eq(notificationRecipients.notificationId, notifications.id),
    )
    .where(and(eq(notificationRecipients.userId, userId), before(cursor)))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(limit + 1);
}

export async function insertNotification(
  tx: DbExecutor,
  notification: typeof notifications.$inferInsert,
) {
  const [created] = await tx
    .insert(notifications)
    .values(notification)
    .onConflictDoNothing({ target: notifications.id })
    .returning(fields);
  return created;
}

export async function findNotification(tx: DbExecutor, id: string) {
  const [existing] = await tx
    .select({ ...fields, senderId: notifications.senderId, recipientCount })
    .from(notifications)
    .where(eq(notifications.id, id));
  return existing;
}

export async function deliverToVerifiedMembers(
  tx: DbExecutor,
  notificationId: string,
) {
  const eligible = tx
    .select({
      notificationId: sql<string>`${notificationId}::uuid`.as(
        "notification_id",
      ),
      userId: users.id,
    })
    .from(users)
    .where(
      and(
        eq(users.emailVerified, true),
        eq(users.status, "active"),
        ne(users.role, "ADMIN"),
        isNull(users.deletedAt),
      ),
    );
  const inserted = await tx.insert(notificationRecipients).select(eligible);
  return inserted.rowCount ?? 0;
}
