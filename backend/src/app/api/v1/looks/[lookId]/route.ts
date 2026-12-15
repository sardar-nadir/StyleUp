import { getSessionUser } from "@/modules/auth/session";
import {
  lookIdentifierParams,
  lookIdParams,
  updateLookSchema,
} from "@/modules/looks/looks.schemas";
import {
  archiveMyLook,
  getLook,
  updateMyLook,
} from "@/modules/looks/looks.service";
import { accountReadLimiter, publicReadLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { readJsonBody } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

import { requireLookOwner } from "../access";

export const GET = createRouteHandler<{ lookId: string }>(
  async ({ request, params, clientIp }) => {
    const user = await getSessionUser(request.headers);
    await enforceRateLimit(
      user ? accountReadLimiter : publicReadLimiter,
      user?.id ?? clientIp,
    );
    const { lookId } = parseInput(lookIdentifierParams, params);
    return ok(await getLook(user, lookId));
  },
);

export const PATCH = createRouteHandler<{ lookId: string }>(
  async ({ request, params, requestId }) => {
    const user = await requireLookOwner(request, true);
    const { lookId } = parseInput(lookIdParams, params);
    const input = await readJsonBody(request, updateLookSchema);
    return ok(await updateMyLook(user, lookId, input, requestId));
  },
);

export const DELETE = createRouteHandler<{ lookId: string }>(
  async ({ request, params, requestId }) => {
    const user = await requireLookOwner(request, true);
    const { lookId } = parseInput(lookIdParams, params);
    return ok(await archiveMyLook(user, lookId, requestId));
  },
);
