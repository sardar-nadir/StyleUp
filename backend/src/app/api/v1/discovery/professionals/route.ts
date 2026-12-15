import { discoveryQuerySchema } from "@/modules/discovery/discovery.schemas";
import { discoverProfessionals } from "@/modules/discovery/discovery.service";
import { publicReadLimiter } from "@/server/http/limits";
import { readSearchParams } from "@/server/http/request";
import { okPage } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

export const GET = createRouteHandler(
  async ({ request }) => {
    const query = readSearchParams(request, discoveryQuerySchema);
    const page = await discoverProfessionals(query);
    return okPage(page.items, {
      limit: query.limit,
      nextCursor: page.nextCursor,
    });
  },
  { rateLimiter: publicReadLimiter },
);
