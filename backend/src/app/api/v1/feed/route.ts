import { feedQuerySchema } from "@/modules/looks/looks.schemas";
import { listGlowFeed } from "@/modules/looks/looks.service";
import { publicReadLimiter } from "@/server/http/limits";
import { readSearchParams } from "@/server/http/request";
import { okPage } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

export const GET = createRouteHandler(
  async ({ request }) => {
    const query = readSearchParams(request, feedQuerySchema);
    const page = await listGlowFeed(query);
    return okPage(page.items, {
      limit: query.limit,
      nextCursor: page.nextCursor,
    });
  },
  { rateLimiter: publicReadLimiter },
);
