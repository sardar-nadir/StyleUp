import { joinWorldSchema } from "@/modules/professionals/locations.schemas";
import {
  joinWorld,
  listMyWorlds,
} from "@/modules/professionals/world-membership.service";
import { readJsonBody } from "@/server/http/request";
import { created, ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

import { requireMyProfessional } from "../access";

export const GET = createRouteHandler(async ({ request }) => {
  const { user } = await requireMyProfessional(request);
  return ok(await listMyWorlds(user));
});

export const POST = createRouteHandler(async ({ request, requestId }) => {
  const { user } = await requireMyProfessional(request, true);
  const { world: slug } = await readJsonBody(request, joinWorldSchema);
  const { world, created: isNew } = await joinWorld(user, slug, requestId);
  return isNew ? created(world) : ok(world);
});
