import { getAvailability } from "@/modules/availability/booking-availability.service";
import { availabilityQuerySchema } from "@/modules/bookings/bookings.schemas";
import { identifierParamSchema } from "@/modules/glow-id/glow-id.schemas";
import { publicReadLimiter } from "@/server/http/limits";
import { readSearchParams } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

export const GET = createRouteHandler<{ identifier: string }>(
  async ({ request, params }) => {
    const { identifier } = parseInput(identifierParamSchema, params);
    return ok(
      await getAvailability(
        identifier,
        readSearchParams(request, availabilityQuerySchema),
      ),
    );
  },
  { rateLimiter: publicReadLimiter },
);
