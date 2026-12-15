import { requireUser } from "@/modules/auth/session";
import { onboardingSchema } from "@/modules/users/users.schemas";
import { completeOnboarding } from "@/modules/users/users.service";
import { accountWriteLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { readJsonBody } from "@/server/http/request";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

/**
 * One-time account type choice for a social sign-in. Refused (409) once an
 * identity exists, so it can never be used to change role afterwards.
 */
export const POST = createRouteHandler(async ({ request }) => {
  const user = await requireUser(request.headers);
  await enforceRateLimit(accountWriteLimiter, user.id);
  const { accountType } = await readJsonBody(request, onboardingSchema);
  return ok(await completeOnboarding(user, accountType));
});
