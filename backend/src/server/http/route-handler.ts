import "server-only";

import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import type { Logger } from "pino";

import { getAppEnv } from "@/config/env/server";
import { getLogger } from "@/infrastructure/logging/logger";

import { assertSameOrigin, isSafeMethod } from "./csrf";
import { enforceRateLimit, type RateLimiter } from "./rate-limit";
import { getRequestId } from "./request";
import { getFrontendClientIp, UNKNOWN_CLIENT_IP } from "./frontend-proxy";
import { errorResponse, toAppError } from "./responses";

export interface HandlerContext<P> {
  request: NextRequest;
  /** Dynamic segments. Untrusted: validate before use. */
  params: P;
  requestId: string;
  clientIp: string;
  logger: Logger;
}

export interface RouteOptions {
  /** Disable only for endpoints that authenticate without cookies (webhooks). */
  csrf?: boolean;
  /**
   * Keyed by client IP only, so one limiter covers every URL of a dynamic route.
   * The instance defines the scope: use separate limiters for separate budgets.
   */
  rateLimiter?: RateLimiter;
}

/**
 * Wraps every route handler with correlation IDs, rate limiting, CSRF checks,
 * no-store caching and safe error responses. It does NOT authenticate: call
 * `requireUser` / `requireRole` inside the handler or service.
 */
export function createRouteHandler<P = Record<string, never>>(
  handler: (context: HandlerContext<P>) => Response | Promise<Response>,
  { csrf = true, rateLimiter }: RouteOptions = {},
) {
  return async (
    request: NextRequest,
    segment: { params: Promise<P> },
  ): Promise<Response> => {
    const startedAt = performance.now();
    const requestId = getRequestId(request.headers);
    const { pathname } = new URL(request.url);
    const logger = getLogger().child({
      requestId,
      method: request.method,
      path: pathname,
    });

    let response: Response;
    try {
      const clientIp =
        pathname === "/api/health"
          ? UNKNOWN_CLIENT_IP
          : getFrontendClientIp(request);
      if (rateLimiter) {
        await enforceRateLimit(rateLimiter, clientIp);
      }
      if (csrf && !isSafeMethod(request.method)) {
        assertSameOrigin(request, getAppEnv().BETTER_AUTH_URL);
      }
      response = await handler({
        request,
        params: await segment.params,
        requestId,
        clientIp,
        logger,
      });
    } catch (error) {
      // Let Next.js control-flow errors (redirect, notFound) through.
      unstable_rethrow(error);
      const appError = toAppError(error);
      if (appError.status >= 500) {
        logger.error({ err: error }, "request failed");
      } else {
        logger.warn({ code: appError.code }, "request rejected");
      }
      response = errorResponse(appError, requestId);
    }

    const headers = new Headers(response.headers);
    headers.set("x-request-id", requestId);
    if (!headers.has("cache-control")) headers.set("cache-control", "no-store");

    logger.info(
      {
        status: response.status,
        durationMs: Math.round(performance.now() - startedAt),
      },
      "request completed",
    );

    return new Response(response.body, { status: response.status, headers });
  };
}
