import { createServiceSchema } from "@/modules/services/services.schemas";
import {
  createMyService,
  listMyServices,
} from "@/modules/services/services.service";
import { paginationQuerySchema } from "@/server/http/pagination";
import { readJsonBody, readSearchParams } from "@/server/http/request";
import { created, okPage } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { requireMyProfessional } from "../access";

export const GET = createRouteHandler(async ({ request }) => {
  const { user } = await requireMyProfessional(request);
  const query = readSearchParams(request, paginationQuerySchema.strict());
  const { items, nextCursor } = await listMyServices(user, query);
  return okPage(items, { limit: query.limit, nextCursor });
});

export const POST = createRouteHandler(async ({ request, requestId }) => {
  const { user } = await requireMyProfessional(request, true);
  return created(
    await createMyService(
      user,
      await readJsonBody(request, createServiceSchema),
      requestId,
    ),
  );
});
