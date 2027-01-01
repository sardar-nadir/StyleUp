import "server-only";

import { z } from "zod";

import { getContactEnv } from "@/config/env/server";
import {
  emailDeliveryAvailable,
  getEmailTransport,
} from "@/infrastructure/email";
import { getLogger } from "@/infrastructure/logging/logger";
import { recordAuditBestEffort } from "@/modules/audit/audit.service";
import { assertPermission, type AuthUser } from "@/modules/auth/authorization";
import { createDatabaseRateLimiter } from "@/server/http/db-rate-limit";
import {
  buildPage,
  decodeCursor,
  encodeCursor,
} from "@/server/http/pagination";
import { enforceRateLimit } from "@/server/http/rate-limit";

import { contactEmail } from "./contact-email";
import { listContactMessages, saveContactMessage } from "./contact.repository";
import type { ContactMessage } from "./contact.schemas";

/** Caps the whole inbox, whatever the number of senders or networks. */
const inboxLimiter = createDatabaseRateLimiter({
  scope: "contact-inbox",
  limit: 120,
  windowSeconds: 60 * 60,
});

/**
 * Saves the message for administrators, then forwards it to the configured
 * inbox when email is available. A forwarding failure leaves the saved copy.
 * Returns false when the message was dropped as automated.
 */
export async function sendContactMessage(
  input: ContactMessage,
  requestId?: string,
) {
  if (input.website) return false;
  await enforceRateLimit(inboxLimiter, "all");
  await saveContactMessage(input);
  try {
    if (emailDeliveryAvailable()) {
      const inbox = getContactEnv().CONTACT_INBOX_EMAIL;
      await getEmailTransport().send(contactEmail(inbox, input));
    }
  } catch {
    getLogger().warn({ requestId }, "contact email forwarding failed");
  }
  return true;
}

const cursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);

export async function getContactMessages(
  actor: AuthUser,
  query: { limit: number; cursor?: string },
  requestId: string,
) {
  assertPermission(actor, "admin.contact.read");
  const rows = await listContactMessages(
    query.limit,
    query.cursor ? decodeCursor(query.cursor, cursorSchema) : undefined,
  );
  const page = buildPage(rows, query.limit, (message) =>
    encodeCursor([message.createdAt.toISOString(), message.id]),
  );
  await recordAuditBestEffort({
    action: "admin.contact_listed",
    actorUserId: actor.id,
    actorRole: actor.role,
    resourceType: "contact_message",
    requestId,
    metadata: { returned: page.items.length },
  });
  return {
    ...page,
    items: page.items.map(({ createdAt, ...message }) => ({
      ...message,
      createdAt: createdAt.toISOString(),
    })),
  };
}
