import "server-only";

import { requirePermission } from "@/modules/auth/session";
import { accountReadLimiter, accountWriteLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";

export async function requireLookOwner(request: Request, write = false) {
  const user = await requirePermission(request.headers, "looks.manage", {
    verified: true,
  });
  await enforceRateLimit(
    write ? accountWriteLimiter : accountReadLimiter,
    user.id,
  );
  return user;
}
