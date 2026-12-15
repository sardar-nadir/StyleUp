import { identifierParamSchema } from "@/modules/glow-id/glow-id.schemas";
import { getPublicProfessionalServices } from "@/modules/professionals/professionals.service";
import { publicReadLimiter } from "@/server/http/limits";
import { paginationQuerySchema } from "@/server/http/pagination";
import { readSearchParams } from "@/server/http/request";
import { okPage } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

export const GET = createRouteHandler<{ identifier: string }>(
  async ({ request, params }) => {
    const { identifier } = parseInput(identifierParamSchema, params);
    const query = readSearchParams(request, paginationQuerySchema.strict());
    const { items, nextCursor } = await getPublicProfessionalServices(
      identifier,
      query,
    );
    return okPage(items, { limit: query.limit, nextCursor });
  },
  { rateLimiter: publicReadLimiter },
);
