import { requirePermission } from "@/modules/auth/session";
import { getMe, updateMe } from "@/modules/users/users.service";
import { updateMeSchema } from "@/modules/users/users.schemas";
import { accountReadLimiter, accountWriteLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { readJsonBody } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

/** The signed-in user's account. Any role; an unverified email is allowed. */
export const GET = createRouteHandler(async ({ request }) => {
  const user = await requirePermission(request.headers, "account.read");
  await enforceRateLimit(accountReadLimiter, user.id);
  return ok(await getMe(user));
});

export const PATCH = createRouteHandler(async ({ request }) => {
  const user = await requirePermission(request.headers, "account.update", {
    verified: true,
  });
  await enforceRateLimit(accountWriteLimiter, user.id);
  const input = await readJsonBody(request, updateMeSchema);
  return ok(await updateMe(user, input));
});
