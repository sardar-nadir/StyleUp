import { requirePermission } from "@/modules/auth/session";
import { mediaService } from "@/modules/media/media.service";
import { mediaIdParams } from "@/modules/media/upload-policy";
import { accountWriteLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

export const POST = createRouteHandler<{ mediaId: string }>(
  async ({ request, params, requestId }) => {
    const user = await requirePermission(request.headers, "media.manage", {
      verified: true,
    });
    await enforceRateLimit(accountWriteLimiter, user.id);
    const { mediaId } = parseInput(mediaIdParams, params);
    return ok(await mediaService.completeUpload(user, mediaId, requestId));
  },
);
