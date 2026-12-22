import { requirePermission } from "@/modules/auth/session";
import { adminWaitlistQuerySchema } from "@/modules/waitlist/waitlist-email.schemas";
import { getEmailWaitlist } from "@/modules/waitlist/waitlist-email.service";
import { accountReadLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { readSearchParams } from "@/server/http/request";
import { okPage } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

export const GET = createRouteHandler(async ({ request }) => {
  const actor = await requirePermission(
    request.headers,
    "admin.waitlist.read",
    { verified: true },
  );
  await enforceRateLimit(accountReadLimiter, actor.id);
  const query = readSearchParams(request, adminWaitlistQuerySchema);
  const page = await getEmailWaitlist(query);
  return okPage(page.items, {
    limit: query.limit,
    nextCursor: page.nextCursor,
  });
});
