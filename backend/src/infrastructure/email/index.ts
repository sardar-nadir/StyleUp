import "server-only";

import { getEmailEnv, getRuntimeEnv } from "@/config/env/server";
import { getLogger } from "@/infrastructure/logging/logger";

import { createResendTransport } from "./resend";
import { createTestTransport } from "./test-transport";
import { EmailDeliveryError, type EmailTransport } from "./types";

export type { EmailMessage, EmailTransport } from "./types";

export function emailDeliveryAvailable() {
  const { RESEND_API_KEY, EMAIL_FROM } = getEmailEnv();
  return (
    Boolean(RESEND_API_KEY && EMAIL_FROM) || getRuntimeEnv().NODE_ENV === "test"
  );
}

let transport: EmailTransport | undefined;

/**
 * Resend when configured. Otherwise:
 * - test: an in-memory mailbox (nothing leaves the process);
 * - development: log that a message was skipped, never its contents;
 * - production: refuse, so a missing configuration is visible and nothing is
 *   silently dropped or leaked to logs.
 */
export function getEmailTransport(): EmailTransport {
  if (transport) return transport;
  const { RESEND_API_KEY, EMAIL_FROM } = getEmailEnv();
  if (RESEND_API_KEY && EMAIL_FROM) {
    return (transport = createResendTransport({
      apiKey: RESEND_API_KEY,
      from: EMAIL_FROM,
    }));
  }
  const { NODE_ENV } = getRuntimeEnv();
  if (NODE_ENV === "test") return (transport = createTestTransport());
  return (transport = {
    async send() {
      getLogger().warn(
        { nodeEnv: NODE_ENV },
        "email not sent: RESEND_API_KEY and EMAIL_FROM are not configured",
      );
      if (NODE_ENV === "production") {
        throw new EmailDeliveryError("Email transport is not configured");
      }
    },
  });
}
