import { z } from "zod";
import {
  bookingIdParams,
  cancelBookingSchema,
} from "@/modules/bookings/bookings.schemas";
import { changeBooking } from "@/modules/bookings/bookings.service";
import { readOptionalJsonBody } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";
import { requireBookingUser } from "../../access";

const actionParams = bookingIdParams.extend({
  action: z.enum(["confirm", "cancel", "complete", "no-show"]),
});
export const POST = createRouteHandler<{ bookingId: string; action: string }>(
  async ({ request, params, requestId }) => {
    const user = await requireBookingUser(request, true);
    const { bookingId, action } = parseInput(actionParams, params);
    const body =
      action === "cancel"
        ? await readOptionalJsonBody(request, cancelBookingSchema)
        : undefined;
    return ok(
      await changeBooking(
        user,
        bookingId,
        action,
        body?.reason ?? null,
        requestId,
        body?.expectedStatus,
      ),
    );
  },
);
