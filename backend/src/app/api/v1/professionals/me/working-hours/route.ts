import { replaceWorkingHoursSchema } from "@/modules/availability/availability.schemas";
import {
  getMyWorkingHours,
  replaceMyWorkingHours,
} from "@/modules/availability/availability.service";
import { readJsonBody } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { requireMyProfessional } from "../access";

export const GET = createRouteHandler(async ({ request }) => {
  const { user } = await requireMyProfessional(request);
  return ok(await getMyWorkingHours(user));
});

export const PUT = createRouteHandler(async ({ request, requestId }) => {
  const { user } = await requireMyProfessional(request, true);
  const { intervals } = await readJsonBody(request, replaceWorkingHoursSchema);
  return ok(await replaceMyWorkingHours(user, intervals, requestId));
});
