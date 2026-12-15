import { identifierParamSchema } from "@/modules/glow-id/glow-id.schemas";
import { getPublicProfessionalProfile } from "@/modules/professionals/professionals.service";
import { publicReadLimiter } from "@/server/http/limits";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

/** Public: no sign-in. `identifier` is a slug or a GlowID. */
export const GET = createRouteHandler<{ identifier: string }>(
  async ({ params }) => {
    const { identifier } = parseInput(identifierParamSchema, params);
    return ok(await getPublicProfessionalProfile(identifier));
  },
  { rateLimiter: publicReadLimiter },
);
