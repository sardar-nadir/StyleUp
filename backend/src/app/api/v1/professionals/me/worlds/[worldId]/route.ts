import { worldIdParamSchema } from "@/modules/professionals/locations.schemas";
import { leaveWorld } from "@/modules/professionals/world-membership.service";
import { noContent } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

import { requireMyProfessional } from "../../access";

export const DELETE = createRouteHandler<{ worldId: string }>(
  async ({ request, params, requestId }) => {
    const { user } = await requireMyProfessional(request, true);
    const { worldId } = parseInput(worldIdParamSchema, params);
    await leaveWorld(user, worldId, requestId);
    return noContent();
  },
);
