import { getMyProfessionalOnboarding } from "@/modules/professionals/professionals.service";
import { bookingScopeQuerySchema } from "@/modules/professionals/professionals.schemas";
import { readSearchParams } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

import { requireMyProfessional } from "../access";

export const GET = createRouteHandler(async ({ request }) => {
  const { user } = await requireMyProfessional(request);
  return ok(
    await getMyProfessionalOnboarding(
      user,
      readSearchParams(request, bookingScopeQuerySchema),
    ),
  );
});
