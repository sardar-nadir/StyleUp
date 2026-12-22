import { waitlistEmailSchema } from "@/modules/waitlist/waitlist-email.schemas";
import { joinEmailWaitlist } from "@/modules/waitlist/waitlist-email.service";
import { worldParamSchema } from "@/modules/worlds/worlds.schemas";
import { createDatabaseRateLimiter } from "@/server/http/db-rate-limit";
import { readJsonBody } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

const rateLimiter = createDatabaseRateLimiter({
  scope: "waitlist-email",
  limit: 25,
  windowSeconds: 60,
});

export const POST = createRouteHandler<{ slug: string }>(
  async ({ request, params }) => {
    const { slug } = parseInput(worldParamSchema, params);
    const { email } = await readJsonBody(request, waitlistEmailSchema, {
      maxBytes: 1024,
    });
    await joinEmailWaitlist(slug, email);
    // Duplicates and new entries receive the same response.
    return ok({ joined: true });
  },
  { rateLimiter },
);
