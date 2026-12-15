import { lookPageSchema } from "@/modules/looks/looks.schemas";
import { listMyLooks } from "@/modules/looks/looks.service";
import { readSearchParams } from "@/server/http/request";
import { okPage } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

import { requireLookOwner } from "../../../looks/access";

export const GET = createRouteHandler(async ({ request }) => {
  const user = await requireLookOwner(request);
  const query = readSearchParams(request, lookPageSchema);
  const page = await listMyLooks(user, query);
  return okPage(page.items, {
    limit: query.limit,
    nextCursor: page.nextCursor,
  });
});
