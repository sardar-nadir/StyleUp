import {
  serviceIdParamSchema,
  updateServiceSchema,
} from "@/modules/services/services.schemas";
import {
  getMyService,
  updateMyService,
} from "@/modules/services/services.service";
import { readJsonBody } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";
import { requireMyProfessional } from "../../access";

export const GET = createRouteHandler<{ serviceId: string }>(
  async ({ request, params }) => {
    const { user } = await requireMyProfessional(request);
    const { serviceId } = parseInput(serviceIdParamSchema, params);
    return ok(await getMyService(user, serviceId));
  },
);

export const PATCH = createRouteHandler<{ serviceId: string }>(
  async ({ request, params, requestId }) => {
    const { user } = await requireMyProfessional(request, true);
    const { serviceId } = parseInput(serviceIdParamSchema, params);
    const input = await readJsonBody(request, updateServiceSchema);
    return ok(await updateMyService(user, serviceId, input, requestId));
  },
);

export const DELETE = createRouteHandler<{ serviceId: string }>(
  async ({ request, params, requestId }) => {
    const { user } = await requireMyProfessional(request, true);
    const { serviceId } = parseInput(serviceIdParamSchema, params);
    return ok(
      await updateMyService(user, serviceId, { isActive: false }, requestId),
    );
  },
);
