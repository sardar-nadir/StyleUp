import { requirePermission } from "@/modules/auth/session";
import { mediaService } from "@/modules/media/media.service";
import { uploadRequestSchema } from "@/modules/media/upload-policy";
import { requireIdentity } from "@/modules/users/users.service";
import { accountWriteLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { readJsonBody } from "@/server/http/request";
import { created } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

export const POST = createRouteHandler(async ({ request, requestId }) => {
  const user = await requirePermission(request.headers, "media.manage", {
    verified: true,
  });
  await enforceRateLimit(accountWriteLimiter, user.id);
  await requireIdentity(user);
  const input = await readJsonBody(request, uploadRequestSchema);
  return created(await mediaService.authorizeUpload(user, input, requestId));
});
