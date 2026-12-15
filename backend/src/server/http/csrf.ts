import "server-only";

import { ForbiddenError } from "@/shared/errors";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isSafeMethod(method: string): boolean {
  return SAFE_METHODS.has(method.toUpperCase());
}

/**
 * CSRF defence for cookie-authenticated route handlers, on top of SameSite=Lax.
 * State-changing requests must prove they come from our own origin. Better
 * Auth's endpoints and Server Actions have their own checks.
 */
export function assertSameOrigin(request: Request, appUrl: string): void {
  if (isSafeMethod(request.method)) return;

  const origin = request.headers.get("origin");
  const allowed = origin
    ? origin === new URL(appUrl).origin
    : request.headers.get("sec-fetch-site") === "same-origin";

  if (!allowed) {
    throw new ForbiddenError("Cross-origin request rejected");
  }
}
