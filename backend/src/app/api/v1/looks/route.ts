import { createLookSchema } from "@/modules/looks/looks.schemas";
import { createMyLook } from "@/modules/looks/looks.service";
import { readJsonBody } from "@/server/http/request";
import { created } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

import { requireLookOwner } from "./access";

export { GET } from "../feed/route";

export const POST = createRouteHandler(async ({ request, requestId }) => {
  const user = await requireLookOwner(request, true);
  const input = await readJsonBody(request, createLookSchema);
  return created(await createMyLook(user, input, requestId));
});
