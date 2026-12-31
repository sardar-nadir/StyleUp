import "server-only";

import type { ApiFailure, ApiSuccess, PageMeta } from "@/shared/types/api";
import { AppError, InternalError, RateLimitError } from "@/shared/errors";

export function ok<T>(data: T, init?: ResponseInit): Response {
  return Response.json({ data } satisfies ApiSuccess<T>, init);
}

/** A page of results. See docs/api-conventions.md. */
export function okPage<T, M extends PageMeta>(items: T[], meta: M): Response {
  return Response.json({ data: items, meta } satisfies ApiSuccess<T[]>);
}

export function created<T>(data: T): Response {
  return ok(data, { status: 201 });
}

export function noContent(): Response {
  return new Response(null, { status: 204 });
}

/** Anything that is not an AppError becomes an opaque 500. */
export function toAppError(error: unknown): AppError {
  return error instanceof AppError
    ? error
    : new InternalError({ cause: error });
}

export function errorResponse(error: AppError, requestId: string): Response {
  const body: ApiFailure = {
    error: {
      code: error.code,
      message: error.publicMessage,
      requestId,
      ...(error.details ? { details: error.details } : {}),
    },
  };

  return Response.json(body, {
    status: error.status,
    headers:
      error instanceof RateLimitError
        ? { "Retry-After": String(error.retryAfterSeconds) }
        : undefined,
  });
}
