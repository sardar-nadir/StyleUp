import { getMyProfessionalPreview } from "@/modules/professionals/professionals.service";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

import { requireMyProfessional } from "../access";

/** The owner's own public page, even while hidden. Never shown to anyone else. */
export const GET = createRouteHandler(async ({ request }) => {
  const { user } = await requireMyProfessional(request);
  return ok(await getMyProfessionalPreview(user));
});
