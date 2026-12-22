import { glowIdAvailabilityQuery } from "@/modules/glow-id/glow-id.schemas";
import { checkGlowIdAvailability } from "@/modules/glow-id/glow-id.service";
import { createDatabaseRateLimiter } from "@/server/http/db-rate-limit";
import { readSearchParams } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

const rateLimiter = createDatabaseRateLimiter({
  scope: "glow-id-availability",
  limit: 30,
  windowSeconds: 60,
});

export const GET = createRouteHandler(
  async ({ request }) => {
    const { handle } = readSearchParams(request, glowIdAvailabilityQuery);
    return ok(await checkGlowIdAvailability(handle));
  },
  { rateLimiter },
);
