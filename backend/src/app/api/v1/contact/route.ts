import { contactMessageSchema } from "@/modules/contact/contact.schemas";
import { sendContactMessage } from "@/modules/contact/contact.service";
import { createDatabaseRateLimiter } from "@/server/http/db-rate-limit";
import { readJsonBody } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

/** Per network: a few messages, then a pause. */
const rateLimiter = createDatabaseRateLimiter({
  scope: "contact",
  limit: 5,
  windowSeconds: 10 * 60,
});

/** A message from the contact page, open to anyone, signed in or not. */
export const POST = createRouteHandler(
  async ({ request, requestId }) => {
    const input = await readJsonBody(request, contactMessageSchema, {
      maxBytes: 8 * 1024,
    });
    await sendContactMessage(input, requestId);
    // An automated submission gets the same answer, so it learns nothing.
    return ok({ sent: true });
  },
  { rateLimiter },
);
