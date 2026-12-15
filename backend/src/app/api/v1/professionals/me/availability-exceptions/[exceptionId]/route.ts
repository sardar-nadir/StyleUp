import {
  exceptionIdParamSchema,
  updateExceptionSchema,
} from "@/modules/availability/availability.schemas";
import {
  deleteMyException,
  saveMyException,
} from "@/modules/availability/availability.service";
import { readJsonBody } from "@/server/http/request";
import { noContent, ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";
import { requireMyProfessional } from "../../access";

export const PATCH = createRouteHandler<{ exceptionId: string }>(
  async ({ request, params, requestId }) => {
    const { user } = await requireMyProfessional(request, true);
    const { exceptionId } = parseInput(exceptionIdParamSchema, params);
    const input = await readJsonBody(request, updateExceptionSchema);
    return ok(await saveMyException(user, input, requestId, exceptionId));
  },
);

export const DELETE = createRouteHandler<{ exceptionId: string }>(
  async ({ request, params, requestId }) => {
    const { user } = await requireMyProfessional(request, true);
    const { exceptionId } = parseInput(exceptionIdParamSchema, params);
    await deleteMyException(user, exceptionId, requestId);
    return noContent();
  },
);
