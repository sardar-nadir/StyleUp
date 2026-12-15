import { requirePermission } from "@/modules/auth/session";
import { requireIdentity } from "@/modules/users/users.service";
import { accountReadLimiter, accountWriteLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";

export async function requireMyProfessional(request: Request, write = false) {
  const user = await requirePermission(
    request.headers,
    "professional_profile.manage",
    { verified: write },
  );
  await enforceRateLimit(
    write ? accountWriteLimiter : accountReadLimiter,
    user.id,
  );
  const { glowId } = await requireIdentity(user);
  return { user, glowId };
}
