import { z } from "zod";
import { lookPublicIdSchema } from "@/modules/bookings/bookings.schemas";
import { getBookingEntry } from "@/modules/bookings/bookings.service";
import { serviceIdParamSchema } from "@/modules/services/services.schemas";
import { publicReadLimiter } from "@/server/http/limits";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

const routeParams = z.strictObject({
  lookId: lookPublicIdSchema,
  ...serviceIdParamSchema.shape,
});
export const GET = createRouteHandler<{ lookId: string; serviceId: string }>(
  async ({ params }) => {
    const { lookId, serviceId } = parseInput(routeParams, params);
    return ok(await getBookingEntry({ lookPublicId: lookId }, serviceId));
  },
  { rateLimiter: publicReadLimiter },
);
