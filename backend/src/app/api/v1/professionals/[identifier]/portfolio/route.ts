import { identifierParamSchema } from "@/modules/glow-id/glow-id.schemas";
import { lookPageSchema } from "@/modules/looks/looks.schemas";
import { listPortfolio } from "@/modules/looks/looks.service";
import { publicReadLimiter } from "@/server/http/limits";
import { readSearchParams } from "@/server/http/request";
import { okPage } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

export const GET = createRouteHandler<{ identifier: string }>(
  async ({ request, params }) => {
    const { identifier } = parseInput(identifierParamSchema, params);
    const query = readSearchParams(request, lookPageSchema);
    const page = await listPortfolio(identifier, query);
    return okPage(page.items, {
      limit: query.limit,
      nextCursor: page.nextCursor,
    });
  },
  { rateLimiter: publicReadLimiter },
);
