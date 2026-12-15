import { bookingReferenceParams } from "@/modules/bookings/bookings.schemas";
import { mediaService } from "@/modules/media/media.service";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";
import { requireBookingUser } from "../../../access";

export const GET = createRouteHandler<{ bookingId: string; mediaId: string }>(
  async ({ request, params }) => {
    const user = await requireBookingUser(request);
    const { bookingId, mediaId } = parseInput(bookingReferenceParams, params);
    return ok(await mediaService.getMedia(user, mediaId, bookingId));
  },
);
