import { adminUserParams } from "@/modules/admin/admin.schemas";
import { getAdminUser } from "@/modules/admin/admin.service";
import { requirePermission } from "@/modules/auth/session";
import { accountReadLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

export const GET = createRouteHandler<{ userId: string }>(
  async ({ request, params, requestId }) => {
    const actor = await requirePermission(request.headers, "admin.users.read", {
      verified: true,
    });
    await enforceRateLimit(accountReadLimiter, actor.id);
    const { userId } = parseInput(adminUserParams, params);
    return ok(await getAdminUser(actor, userId, requestId));
  },
);
