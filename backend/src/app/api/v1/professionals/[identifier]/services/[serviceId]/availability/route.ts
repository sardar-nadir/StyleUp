import { getAvailability } from "@/modules/availability/booking-availability.service";
import { serviceAvailabilityQuerySchema } from "@/modules/bookings/bookings.schemas";
import { identifierParamSchema } from "@/modules/glow-id/glow-id.schemas";
import { serviceIdParamSchema } from "@/modules/services/services.schemas";
import { publicReadLimiter } from "@/server/http/limits";
import { readSearchParams } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

const routeParams = identifierParamSchema.extend(serviceIdParamSchema.shape);
export const GET = createRouteHandler<{
  identifier: string;
  serviceId: string;
}>(
  async ({ request, params }) => {
    const { identifier, serviceId } = parseInput(routeParams, params);
    return ok(
      await getAvailability(identifier, {
        ...readSearchParams(request, serviceAvailabilityQuerySchema),
        serviceId,
      }),
    );
  },
  { rateLimiter: publicReadLimiter },
);
