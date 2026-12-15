import { identifierParamSchema } from "@/modules/glow-id/glow-id.schemas";
import { getPublicProfessionalService } from "@/modules/professionals/professionals.service";
import { serviceIdParamSchema } from "@/modules/services/services.schemas";
import { publicReadLimiter } from "@/server/http/limits";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

const paramsSchema = identifierParamSchema.extend(serviceIdParamSchema.shape);

export const GET = createRouteHandler<{
  identifier: string;
  serviceId: string;
}>(
  async ({ params }) => {
    const { identifier, serviceId } = parseInput(paramsSchema, params);
    return ok(await getPublicProfessionalService(identifier, serviceId));
  },
  { rateLimiter: publicReadLimiter },
);
