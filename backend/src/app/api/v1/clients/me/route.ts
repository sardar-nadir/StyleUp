import { verificationAllows } from "@/modules/auth/email-verification-policy";

import { requirePermission } from "@/modules/auth/session";
import {
  getMyClientProfile,
  updateMyClientProfile,
} from "@/modules/clients/clients.service";
import { updateClientProfileSchema } from "@/modules/clients/clients.schemas";
import { requireIdentity } from "@/modules/users/users.service";
import { accountReadLimiter, accountWriteLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { readJsonBody } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

export const GET = createRouteHandler(async ({ request }) => {
  const user = await requirePermission(
    request.headers,
    "client_profile.manage",
  );
  await enforceRateLimit(accountReadLimiter, user.id);
  await requireIdentity(user);
  return ok(await getMyClientProfile(user.id, verificationAllows(user)));
});

export const PATCH = createRouteHandler(async ({ request }) => {
  const user = await requirePermission(
    request.headers,
    "client_profile.manage",
    {
      verified: true,
    },
  );
  await enforceRateLimit(accountWriteLimiter, user.id);
  await requireIdentity(user);
  const input = await readJsonBody(request, updateClientProfileSchema);
  return ok(await updateMyClientProfile(user.id, input));
});
