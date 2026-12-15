import { getPublicProfileByGlowId } from "@/modules/glow-id/glow-id.public";
import { identifierParamSchema } from "@/modules/glow-id/glow-id.schemas";
import { publicReadLimiter } from "@/server/http/limits";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

/** Public: no sign-in. Unknown, private and disabled profiles all return 404. */
export const GET = createRouteHandler<{ identifier: string }>(
  async ({ params }) => {
    const { identifier } = parseInput(identifierParamSchema, params);
    return ok(await getPublicProfileByGlowId(identifier));
  },
  { rateLimiter: publicReadLimiter },
);
