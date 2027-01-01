import "server-only";

import { z } from "zod";

import { getDb } from "@/infrastructure/db/client";
import { recordAudit } from "@/modules/audit/audit.service";
import { assertPermission, type AuthUser } from "@/modules/auth/authorization";
import {
  buildPage,
  decodeCursor,
  encodeCursor,
} from "@/server/http/pagination";
import { ConflictError, EmailNotVerifiedError } from "@/shared/errors";

import {
  deliverToVerifiedMembers,
  findNotification,
  insertNotification,
  listMemberNotifications,
  listSentNotifications,
} from "./notifications.repository";
import type { SendNotification } from "./notifications.schemas";

const cursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);
type Query = { limit: number; cursor?: string };
const after = (cursor?: string) =>
  cursor ? decodeCursor(cursor, cursorSchema) : undefined;

function pageOf<T extends { id: string; createdAt: Date }>(
  rows: T[],
  limit: number,
) {
  const page = buildPage(rows, limit, (row) =>
    encodeCursor([row.createdAt.toISOString(), row.id]),
  );
  return {
    ...page,
    items: page.items.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export async function getSentNotifications(actor: AuthUser, query: Query) {
  assertPermission(actor, "admin.notifications.manage");
  return pageOf(
    await listSentNotifications(query.limit, after(query.cursor)),
    query.limit,
  );
}

export async function getMemberNotifications(actor: AuthUser, query: Query) {
  assertPermission(actor, "notifications.read");
  if (!actor.emailVerified) throw new EmailNotVerifiedError();
  return pageOf(
    await listMemberNotifications(actor.id, query.limit, after(query.cursor)),
    query.limit,
  );
}

export async function sendNotification(
  actor: AuthUser,
  input: SendNotification,
  requestId: string,
) {
  assertPermission(actor, "admin.notifications.manage");
  const { idempotencyKey: id, title, message } = input;
  return getDb().transaction(async (tx) => {
    const created = await insertNotification(tx, {
      id,
      senderId: actor.id,
      title,
      message,
    });
    if (!created) {
      const existing = await findNotification(tx, id);
      if (
        !existing ||
        existing.senderId !== actor.id ||
        existing.title !== title ||
        existing.message !== message
      ) {
        throw new ConflictError(
          "This notification request has already been used",
        );
      }
      return { id, recipientCount: existing.recipientCount };
    }

    const recipientCount = await deliverToVerifiedMembers(tx, id);
    if (recipientCount === 0)
      throw new ConflictError(
        "No verified members can receive this notification",
      );
    await recordAudit(tx, {
      action: "admin.notification_sent",
      actorUserId: actor.id,
      actorRole: actor.role,
      resourceType: "notification",
      resourceId: id,
      requestId,
      metadata: { recipientCount },
    });
    return { id, recipientCount };
  });
}
