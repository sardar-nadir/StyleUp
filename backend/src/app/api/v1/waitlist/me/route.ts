import { requirePermission } from "@/modules/auth/session";
import { listMyWaitlist } from "@/modules/waitlist/waitlist.service";
import { requireIdentity } from "@/modules/users/users.service";
import { accountReadLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

/** The caller's own waitlist entries. */
export const GET = createRouteHandler(async ({ request }) => {
  const user = await requirePermission(request.headers, "waitlist.manage");
  await enforceRateLimit(accountReadLimiter, user.id);
  await requireIdentity(user);
  return ok(await listMyWaitlist(user));
});
