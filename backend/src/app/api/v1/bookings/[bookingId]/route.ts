import { bookingIdParams } from "@/modules/bookings/bookings.schemas";
import { getBooking } from "@/modules/bookings/bookings.service";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";
import { requireBookingUser } from "../access";

export const GET = createRouteHandler<{ bookingId: string }>(
  async ({ request, params }) => {
    const user = await requireBookingUser(request);
    const { bookingId } = parseInput(bookingIdParams, params);
    return ok(await getBooking(user, bookingId));
  },
);
