import { worldParamSchema } from "@/modules/worlds/worlds.schemas";
import { getWorldDto } from "@/modules/worlds/worlds.service";
import { publicReadLimiter } from "@/server/http/limits";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

/** Public. */
export const GET = createRouteHandler<{ slug: string }>(
  async ({ params }) => {
    const { slug } = parseInput(worldParamSchema, params);
    return ok(await getWorldDto(slug));
  },
  { rateLimiter: publicReadLimiter },
);
