import { requirePermission } from "@/modules/auth/session";
import { getMemberNotifications } from "@/modules/notifications/notifications.service";
import { accountReadLimiter } from "@/server/http/limits";
import { paginationQuerySchema } from "@/server/http/pagination";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { readSearchParams } from "@/server/http/request";
import { okPage } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

export const GET = createRouteHandler(async ({ request }) => {
  const actor = await requirePermission(request.headers, "notifications.read", {
    verified: true,
  });
  await enforceRateLimit(accountReadLimiter, actor.id);
  const query = readSearchParams(request, paginationQuerySchema.strict());
  const page = await getMemberNotifications(actor, query);
  return okPage(page.items, {
    limit: query.limit,
    nextCursor: page.nextCursor,
  });
});
