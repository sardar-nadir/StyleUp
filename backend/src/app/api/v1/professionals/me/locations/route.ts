import { createLocationSchema } from "@/modules/professionals/locations.schemas";
import {
  createMyLocation,
  listMyLocations,
} from "@/modules/professionals/locations.service";
import { readJsonBody } from "@/server/http/request";
import { created, ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

import { requireMyProfessional } from "../access";

export const GET = createRouteHandler(async ({ request }) => {
  const { user } = await requireMyProfessional(request);
  return ok(await listMyLocations(user));
});

export const POST = createRouteHandler(async ({ request, requestId }) => {
  const { user } = await requireMyProfessional(request, true);
  const input = await readJsonBody(request, createLocationSchema);
  return created(await createMyLocation(user, input, requestId));
});
