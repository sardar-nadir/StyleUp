import {
  getMyProfessionalProfile,
  updateMyProfessionalProfile,
} from "@/modules/professionals/professionals.service";
import { updateProfessionalProfileSchema } from "@/modules/professionals/professionals.schemas";
import { readJsonBody } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

import { requireMyProfessional } from "./access";

export const GET = createRouteHandler(async ({ request }) => {
  const { user, glowId } = await requireMyProfessional(request);
  return ok(await getMyProfessionalProfile(user, glowId));
});

export const PATCH = createRouteHandler(async ({ request }) => {
  const { user, glowId } = await requireMyProfessional(request, true);
  const input = await readJsonBody(request, updateProfessionalProfileSchema);
  return ok(await updateMyProfessionalProfile(user, glowId, input));
});
