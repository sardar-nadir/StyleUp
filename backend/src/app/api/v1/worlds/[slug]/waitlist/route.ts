import { requirePermission } from "@/modules/auth/session";
import {
  joinWaitlist,
  leaveWaitlist,
} from "@/modules/waitlist/waitlist.service";
import { worldParamSchema } from "@/modules/worlds/worlds.schemas";
import { requireIdentity } from "@/modules/users/users.service";
import { accountWriteLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { created, ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";
import { parseInput } from "@/shared/validation";

/**
 * Join the caller's side of the waitlist (client or professional, from their
 * role). 201 on first join, 200 if already joined. No request body.
 */
export const POST = createRouteHandler<{ slug: string }>(
  async ({ request, params }) => {
    const { slug } = parseInput(worldParamSchema, params);
    const user = await requirePermission(request.headers, "waitlist.manage", {
      verified: true,
    });
    await enforceRateLimit(accountWriteLimiter, user.id);
    await requireIdentity(user);
    const { entry, created: isNew } = await joinWaitlist(user, slug);
    return isNew ? created(entry) : ok(entry);
  },
);

/** Withdraw the caller's own entry. Idempotent. */
export const DELETE = createRouteHandler<{ slug: string }>(
  async ({ request, params }) => {
    const { slug } = parseInput(worldParamSchema, params);
    const user = await requirePermission(request.headers, "waitlist.manage", {
      verified: true,
    });
    await enforceRateLimit(accountWriteLimiter, user.id);
    await requireIdentity(user);
    return ok(await leaveWaitlist(user, slug));
  },
);
