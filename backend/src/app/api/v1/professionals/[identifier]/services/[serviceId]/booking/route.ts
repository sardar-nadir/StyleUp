import { getBookingEntry } from "@/modules/bookings/bookings.service";
import { identifierParamSchema } from "@/modules/glow-id/glow-id.schemas";
import { serviceIdParamSchema } from "@/modules/services/services.schemas";
import { publicReadLimiter } from "@/server/http/limits";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

const routeParams = identifierParamSchema.extend(serviceIdParamSchema.shape);
export const GET = createRouteHandler<{
  identifier: string;
  serviceId: string;
}>(
  async ({ params }) => {
    const { identifier, serviceId } = parseInput(routeParams, params);
    return ok(await getBookingEntry({ identifier }, serviceId));
  },
  { rateLimiter: publicReadLimiter },
);
