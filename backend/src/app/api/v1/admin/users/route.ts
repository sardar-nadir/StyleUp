import { adminUsersQuerySchema } from "@/modules/admin/admin.schemas";
import { getAdminUsers } from "@/modules/admin/admin.service";
import { requirePermission } from "@/modules/auth/session";
import { accountReadLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { readSearchParams } from "@/server/http/request";
import { okPage } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

export const GET = createRouteHandler(async ({ request, requestId }) => {
  const actor = await requirePermission(request.headers, "admin.users.read", {
    verified: true,
  });
  await enforceRateLimit(accountReadLimiter, actor.id);
  const query = readSearchParams(request, adminUsersQuerySchema);
  const page = await getAdminUsers(actor, query, requestId);
  return okPage(page.items, {
    limit: query.limit,
    nextCursor: page.nextCursor,
    ...page.counts,
  });
});
