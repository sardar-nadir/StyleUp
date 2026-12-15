import { listWorldDtos } from "@/modules/worlds/worlds.service";
import { publicReadLimiter } from "@/server/http/limits";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

/** Public: all six Beauty Worlds with their current capabilities. */
export const GET = createRouteHandler(async () => ok(await listWorldDtos()), {
  rateLimiter: publicReadLimiter,
});
