import { getSessionUser, requirePermission } from "@/modules/auth/session";
import { mediaService } from "@/modules/media/media.service";
import { mediaIdParams } from "@/modules/media/upload-policy";
import {
  accountReadLimiter,
  accountWriteLimiter,
  publicReadLimiter,
} from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

export const GET = createRouteHandler<{ mediaId: string }>(
  async ({ request, params, clientIp }) => {
    const user = await getSessionUser(request.headers);
    await enforceRateLimit(
      user ? accountReadLimiter : publicReadLimiter,
      user?.id ?? clientIp,
    );
    const { mediaId } = parseInput(mediaIdParams, params);
    return ok(await mediaService.getMedia(user, mediaId));
  },
);

export const DELETE = createRouteHandler<{ mediaId: string }>(
  async ({ request, params, requestId }) => {
    const user = await requirePermission(request.headers, "media.manage", {
      verified: true,
    });
    await enforceRateLimit(accountWriteLimiter, user.id);
    const { mediaId } = parseInput(mediaIdParams, params);
    return ok(await mediaService.deleteMedia(user, mediaId, requestId));
  },
);
