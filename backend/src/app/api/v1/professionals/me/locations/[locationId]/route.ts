import {
  locationIdParamSchema,
  updateLocationSchema,
} from "@/modules/professionals/locations.schemas";
import {
  deactivateMyLocation,
  getMyLocation,
  updateMyLocation,
} from "@/modules/professionals/locations.service";
import { readJsonBody } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

import { requireMyProfessional } from "../../access";

export const GET = createRouteHandler<{ locationId: string }>(
  async ({ request, params }) => {
    const { user } = await requireMyProfessional(request);
    const { locationId } = parseInput(locationIdParamSchema, params);
    return ok(await getMyLocation(user, locationId));
  },
);

export const PATCH = createRouteHandler<{ locationId: string }>(
  async ({ request, params, requestId }) => {
    const { user } = await requireMyProfessional(request, true);
    const { locationId } = parseInput(locationIdParamSchema, params);
    const input = await readJsonBody(request, updateLocationSchema);
    return ok(await updateMyLocation(user, locationId, input, requestId));
  },
);

export const DELETE = createRouteHandler<{ locationId: string }>(
  async ({ request, params, requestId }) => {
    const { user } = await requireMyProfessional(request, true);
    const { locationId } = parseInput(locationIdParamSchema, params);
    return ok(await deactivateMyLocation(user, locationId, requestId));
  },
);
