import "server-only";
import { requirePermission } from "@/modules/auth/session";
import type { Permission } from "@/modules/auth/permissions";
import { accountReadLimiter, accountWriteLimiter } from "@/server/http/limits";
import { enforceRateLimit } from "@/server/http/rate-limit";

export async function requireBookingUser(
  request: Request,
  write = false,
  permission: Permission = "bookings.manage",
) {
  const user = await requirePermission(request.headers, permission, {
    verified: true,
  });
  await enforceRateLimit(
    write ? accountWriteLimiter : accountReadLimiter,
    user.id,
  );
  return user;
}
