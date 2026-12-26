import "server-only";

import { getContactEnv } from "@/config/env/server";
import {
  emailDeliveryAvailable,
  getEmailTransport,
} from "@/infrastructure/email";
import { createDatabaseRateLimiter } from "@/server/http/db-rate-limit";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { ServiceUnavailableError } from "@/shared/errors";

import { contactEmail } from "./contact-email";
import type { ContactMessage } from "./contact.schemas";

/** Caps the whole inbox, whatever the number of senders or networks. */
const inboxLimiter = createDatabaseRateLimiter({
  scope: "contact-inbox",
  limit: 120,
  windowSeconds: 60 * 60,
});

const NOT_OPEN = "Messages cannot be delivered yet";

/**
 * Sends a contact-page message to the one configured inbox. The recipient comes
 * from configuration only; the visitor's address is at most the Reply-To.
 * Returns false when the message was dropped as automated.
 */
export async function sendContactMessage(input: ContactMessage) {
  if (input.website) return false;
  const inbox = getContactEnv().CONTACT_INBOX_EMAIL;
  if (!inbox || !emailDeliveryAvailable()) {
    throw new ServiceUnavailableError(NOT_OPEN);
  }
  await enforceRateLimit(inboxLimiter, "all");
  try {
    await getEmailTransport().send(contactEmail(inbox, input));
  } catch {
    throw new ServiceUnavailableError(NOT_OPEN);
  }
  return true;
}
