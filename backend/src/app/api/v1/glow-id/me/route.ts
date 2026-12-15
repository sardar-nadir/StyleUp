import { requirePermission } from "@/modules/auth/session";
import { getMyGlowId } from "@/modules/glow-id/glow-id.service";
import { requireIdentity } from "@/modules/users/users.service";
import { accountReadLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { NotFoundError } from "@/shared/errors";

export const GET = createRouteHandler(async ({ request }) => {
  const user = await requirePermission(request.headers, "glowid.read");
  await enforceRateLimit(accountReadLimiter, user.id);
  await requireIdentity(user); // repairs a half-provisioned account, or 403 ONBOARDING_REQUIRED
  const glow = await getMyGlowId(user.id);
  if (!glow) throw new NotFoundError();
  return ok(glow);
});
