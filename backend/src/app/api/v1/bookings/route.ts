import {
  bookingsQuerySchema,
  createBookingSchema,
  idempotencyKeySchema,
} from "@/modules/bookings/bookings.schemas";
import {
  createBooking,
  listBookings,
} from "@/modules/bookings/bookings.service";
import { requireIdentity } from "@/modules/users/users.service";
import { readJsonBody, readSearchParams } from "@/server/http/request";
import { created, ok, okPage } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";
import { requireBookingUser } from "./access";

export const GET = createRouteHandler(async ({ request }) => {
  const user = await requireBookingUser(request);
  const query = readSearchParams(request, bookingsQuerySchema);
  const page = await listBookings(user, query);
  return okPage(page.items, {
    limit: query.limit,
    nextCursor: page.nextCursor,
  });
});
export const POST = createRouteHandler(async ({ request, requestId }) => {
  const user = await requireBookingUser(request, true, "bookings.create");
  await requireIdentity(user);
  const key = parseInput(
    idempotencyKeySchema,
    request.headers.get("Idempotency-Key"),
  );
  const body = await readJsonBody(request, createBookingSchema);
  const result = await createBooking(user, body, key, requestId);
  return result.created ? created(result.booking) : ok(result.booking);
});
