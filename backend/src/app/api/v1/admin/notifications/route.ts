import { requirePermission } from "@/modules/auth/session";
import { sendNotificationSchema } from "@/modules/notifications/notifications.schemas";
import {
  getSentNotifications,
  sendNotification,
} from "@/modules/notifications/notifications.service";
import { accountReadLimiter, accountWriteLimiter } from "@/server/http/limits";
import { paginationQuerySchema } from "@/server/http/pagination";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { readJsonBody, readSearchParams } from "@/server/http/request";
import { ok, okPage } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

export const GET = createRouteHandler(async ({ request }) => {
  const actor = await requirePermission(
    request.headers,
    "admin.notifications.manage",
    { verified: true },
  );
  await enforceRateLimit(accountReadLimiter, actor.id);
  const query = readSearchParams(request, paginationQuerySchema.strict());
  const page = await getSentNotifications(actor, query);
  return okPage(page.items, {
    limit: query.limit,
    nextCursor: page.nextCursor,
  });
});

export const POST = createRouteHandler(async ({ request, requestId }) => {
  const actor = await requirePermission(
    request.headers,
    "admin.notifications.manage",
    { verified: true },
  );
  await enforceRateLimit(accountWriteLimiter, actor.id);
  const input = await readJsonBody(request, sendNotificationSchema, {
    maxBytes: 16 * 1024,
  });
  return ok(await sendNotification(actor, input, requestId));
});
