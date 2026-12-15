import { createExceptionSchema } from "@/modules/availability/availability.schemas";
import {
  exceptionQuerySchema,
  listMyExceptions,
  saveMyException,
} from "@/modules/availability/availability.service";
import { readJsonBody, readSearchParams } from "@/server/http/request";
import { created, okPage } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { requireMyProfessional } from "../access";

export const GET = createRouteHandler(async ({ request }) => {
  const { user } = await requireMyProfessional(request);
  const query = readSearchParams(request, exceptionQuerySchema);
  const { items, nextCursor } = await listMyExceptions(user, query);
  return okPage(items, { limit: query.limit, nextCursor });
});

export const POST = createRouteHandler(async ({ request, requestId }) => {
  const { user } = await requireMyProfessional(request, true);
  return created(
    await saveMyException(
      user,
      await readJsonBody(request, createExceptionSchema),
      requestId,
    ),
  );
});
