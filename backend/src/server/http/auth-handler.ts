import "server-only";

import { toNextJsHandler } from "better-auth/next-js";

import { getLogger } from "@/infrastructure/logging/logger";
import { getAuth } from "@/modules/auth/auth";

import { getRequestId } from "./request";
import {
  AUTH_IP_HEADER,
  getFrontendClientIp,
  PROXY_HEADER,
} from "./frontend-proxy";
import { AppError } from "@/shared/errors";

type Handler = ReturnType<typeof toNextJsHandler>;
let handler: Handler | undefined;
// Created lazily so building the app does not require secrets.
const getHandler = () => (handler ??= toNextJsHandler(getAuth()));

/**
 * Thin envelope around Better Auth's handler. It deliberately does NOT use
 * createRouteHandler: Better Auth owns its request and response format and does
 * its own origin/CSRF validation against trustedOrigins. This adds only what
 * every response needs:
 *   - a request id (reused if well-formed) for log correlation;
 *   - `Retry-After` on 429 (Better Auth sends `X-Retry-After`);
 *   - `Cache-Control: no-store`, so credentials and sessions are never cached;
 *   - a safe generic 500 if the handler itself throws;
 *   - no session token in sign-in/sign-up JSON (the HttpOnly cookie is the
 *     credential; the body copy is unnecessary exposure to page scripts);
 *   - path-only logging: query strings carry verification and reset tokens.
 */

/** Responses whose JSON body repeats the session token that the cookie carries. */
const TOKEN_ECHO_PATHS = /^\/api\/auth\/(sign-in\/|sign-up\/|verify-email$)/;

async function withoutSessionToken(response: Response, pathname: string) {
  const isJson = response.headers
    .get("content-type")
    ?.includes("application/json");
  if (
    !isJson ||
    !response.ok ||
    !TOKEN_ECHO_PATHS.test(pathname) ||
    !response.headers.has("set-cookie")
  ) {
    return response;
  }
  try {
    const body: unknown = await response.clone().json();
    if (body && typeof body === "object" && "token" in body) {
      const rest: Record<string, unknown> = { ...body };
      delete rest.token;
      const headers = new Headers(response.headers);
      headers.delete("content-length");
      return new Response(JSON.stringify(rest), {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }
  } catch {
    // Not JSON after all: pass it through untouched.
  }
  return response;
}
/** Authentication bodies are tiny; anything bigger is not a legitimate request. */
const MAX_AUTH_BODY_BYTES = 64 * 1024;

class BodyTooLarge extends Error {}

const TRIM_EMAIL_PATHS = new Set([
  "/api/auth/sign-up/email",
  "/api/auth/sign-in/email",
  "/api/auth/request-password-reset",
  "/api/auth/send-verification-email",
]);

// Better Auth validates the body before the endpoint hook runs.
function trimEmailBody(body: Buffer<ArrayBuffer>, headers: Headers): BodyInit {
  const type = headers.get("content-type")?.split(";")[0];
  if (type === "application/x-www-form-urlencoded") {
    const fields = new URLSearchParams(body.toString());
    const emails = fields.getAll("email");
    if (emails.length === 1 && emails[0] !== emails[0]!.trim()) {
      fields.set("email", emails[0]!.trim());
      return fields.toString();
    }
  }
  if (type === "application/json") {
    try {
      const fields = JSON.parse(body.toString());
      if (
        typeof fields?.email === "string" &&
        fields.email !== fields.email.trim()
      ) {
        fields.email = fields.email.trim();
        return JSON.stringify(fields);
      }
    } catch {
      // Let Better Auth report a malformed request.
    }
  }
  return body;
}

/**
 * Copies the incoming request with the extra headers. `new Request(request, ...)`
 * is not used on purpose: under the Next.js server runtime the incoming object
 * comes from a different Request implementation, and constructing from it throws
 * ("Cannot read private member #state"). Building from its parts is portable.
 */
async function rebuild(
  request: Request,
  headers: Headers,
  pathname: string,
): Promise<Request> {
  if (request.method === "GET" || request.method === "HEAD") {
    return new Request(request.url, { method: request.method, headers });
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_AUTH_BODY_BYTES) throw new BodyTooLarge();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  if (request.body) {
    for await (const chunk of request.body) {
      bytes += chunk.byteLength;
      if (bytes > MAX_AUTH_BODY_BYTES) throw new BodyTooLarge();
      chunks.push(chunk);
    }
  }
  const raw = bytes > 0 ? Buffer.concat(chunks, bytes) : undefined;
  const body =
    raw && request.method === "POST" && TRIM_EMAIL_PATHS.has(pathname)
      ? trimEmailBody(raw, headers)
      : raw;
  if (body !== raw) headers.delete("content-length");
  return new Request(request.url, {
    method: request.method,
    headers,
    body,
  });
}

export async function handleAuthRequest(
  request: Request,
  method: keyof Pick<Handler, "GET" | "POST">,
): Promise<Response> {
  const startedAt = performance.now();
  const requestId = getRequestId(request.headers);
  const { pathname } = new URL(request.url);
  const logger = getLogger().child({ requestId, method, path: pathname });

  const headers = new Headers(request.headers);
  headers.set("x-request-id", requestId);

  let response: Response;
  try {
    headers.set(AUTH_IP_HEADER, getFrontendClientIp(request));
    headers.delete(PROXY_HEADER);
    response = await withoutSessionToken(
      await getHandler()[method](await rebuild(request, headers, pathname)),
      pathname,
    );
  } catch (err) {
    if (err instanceof BodyTooLarge) {
      response = Response.json(
        {
          error: {
            code: "PAYLOAD_TOO_LARGE",
            message: "Request body too large",
            requestId,
          },
        },
        { status: 413 },
      );
    } else if (err instanceof AppError) {
      response = Response.json(
        {
          error: { code: err.code, message: err.publicMessage, requestId },
        },
        { status: err.status },
      );
    } else {
      logger.error({ err }, "auth handler failed");
      response = Response.json(
        {
          error: {
            code: "INTERNAL_ERROR",
            message: "Something went wrong",
            requestId,
          },
        },
        { status: 500 },
      );
    }
  }

  const out = new Headers(response.headers);
  out.set("x-request-id", requestId);
  if (!out.has("cache-control")) out.set("cache-control", "no-store");
  const retryAfter = out.get("x-retry-after");
  if (response.status === 429 && retryAfter && !out.has("retry-after")) {
    out.set("retry-after", retryAfter);
  }

  const status = response.status;
  const fields = {
    status,
    durationMs: Math.round(performance.now() - startedAt),
  };
  if (status >= 500) logger.error(fields, "auth request completed");
  else if (status >= 400) logger.warn(fields, "auth request rejected");
  else logger.info(fields, "auth request completed");

  return new Response(response.body, {
    status,
    statusText: response.statusText,
    headers: out,
  });
}
