import { requirePermission } from "@/modules/auth/session";
import { historyQuerySchema } from "@/modules/bookings/bookings.schemas";
import { getClientHistory } from "@/modules/bookings/bookings.service";
import { accountReadLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { readSearchParams } from "@/server/http/request";
import { okPage } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

export const GET = createRouteHandler(async ({ request }) => {
  const user = await requirePermission(
    request.headers,
    "client_profile.manage",
    { verified: true },
  );
  await enforceRateLimit(accountReadLimiter, user.id);
  const query = readSearchParams(request, historyQuerySchema);
  const page = await getClientHistory(user.id, query);
  return okPage(page.items, {
    limit: query.limit,
    nextCursor: page.nextCursor,
  });
});
