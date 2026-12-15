import {
  adminDisableSchema,
  adminUserParams,
} from "@/modules/admin/admin.schemas";
import { disableAccount } from "@/modules/admin/admin.service";
import { requirePermission } from "@/modules/auth/session";
import { accountWriteLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { readOptionalJsonBody } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

export const POST = createRouteHandler<{ userId: string }>(
  async ({ request, params, requestId }) => {
    const actor = await requirePermission(
      request.headers,
      "admin.users.disable",
      { verified: true },
    );
    await enforceRateLimit(accountWriteLimiter, actor.id);
    const { userId } = parseInput(adminUserParams, params);
    const body = await readOptionalJsonBody(request, adminDisableSchema);
    return ok(
      await disableAccount({
        actor,
        targetUserId: userId.toLowerCase(),
        reason: body?.reason ?? undefined,
        requestId,
      }),
    );
  },
);
