import "server-only";

import {
  EmailDeliveryError,
  type EmailMessage,
  type EmailTransport,
} from "./types";

const ENDPOINT = "https://api.resend.com/emails";

/** Resend's HTTP API over fetch: no SDK dependency. */
export function createResendTransport({
  apiKey,
  from,
  timeoutMs = 10_000,
}: {
  apiKey: string;
  from: string;
  timeoutMs?: number;
}): EmailTransport {
  return {
    async send(message: EmailMessage) {
      let response: Response;
      try {
        response = await fetch(ENDPOINT, {
          method: "POST",
          headers: {
            authorization: `Bearer ${apiKey}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: [message.to],
            subject: message.subject,
            text: message.text,
            html: message.html,
            ...(message.replyTo && { reply_to: [message.replyTo] }),
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new EmailDeliveryError("Email provider unreachable");
      }
      if (!response.ok) {
        throw new EmailDeliveryError(
          "Email provider rejected the message",
          response.status,
        );
      }
    },
  };
}
