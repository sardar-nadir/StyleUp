import { requirePermission } from "@/modules/auth/session";
import { getContactMessages } from "@/modules/contact/contact.service";
import { accountReadLimiter } from "@/server/http/limits";
import { paginationQuerySchema } from "@/server/http/pagination";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { readSearchParams } from "@/server/http/request";
import { okPage } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

export const GET = createRouteHandler(async ({ request, requestId }) => {
  const actor = await requirePermission(request.headers, "admin.contact.read", {
    verified: true,
  });
  await enforceRateLimit(accountReadLimiter, actor.id);
  const query = readSearchParams(request, paginationQuerySchema.strict());
  const page = await getContactMessages(actor, query, requestId);
  return okPage(page.items, {
    limit: query.limit,
    nextCursor: page.nextCursor,
  });
});
