import { NextResponse, type NextRequest } from "next/server";

import { apiErrorResponse } from "@/lib/api-error-response";
import { backendGateway } from "@/lib/backend-gateway";

export function proxy(request: NextRequest) {
  // eslint-disable-next-line no-restricted-syntax -- Vercel runtime metadata is server-side here.
  const onVercel = process.env.VERCEL === "1";
  // eslint-disable-next-line no-restricted-syntax -- Server-only Next.js proxy entrypoint.
  const trustPlatformIp = process.env.STYLEUP_TRUST_VERCEL_IP === "true";
  const { pathname, search, searchParams } = request.nextUrl;
  const gateway = backendGateway(pathname, {
    method: request.method,
    search,
    platformIp:
      onVercel && trustPlatformIp
        ? (request.headers.get("x-vercel-forwarded-for")?.trim() ?? "")
        : "",
  });
  if (!gateway) {
    return apiErrorResponse(
      503,
      "SERVICE_UNAVAILABLE",
      "Service temporarily unavailable",
    );
  }

  // Empty query values can fail Vercel's signed rewrite before validation.
  if (
    pathname === "/api/v1/glow-id/availability" &&
    (request.method === "GET" || request.method === "HEAD") &&
    !searchParams.get("handle")?.trim()
  ) {
    return apiErrorResponse(422, "VALIDATION_ERROR", "Validation failed", [
      { path: "handle", message: "Enter a GlowID." },
    ]);
  }

  const headers = new Headers(request.headers);
  for (const name of [
    "forwarded",
    "x-forwarded-for",
    "x-real-ip",
    "x-vercel-forwarded-for",
    "cf-connecting-ip",
    "true-client-ip",
    "x-styleup-proxy",
    "x-styleup-rate-ip",
  ])
    headers.delete(name);

  if (gateway.assertion) headers.set("x-styleup-proxy", gateway.assertion);
  return NextResponse.rewrite(gateway.upstream, { request: { headers } });
}

export const config = { matcher: ["/api/auth/:path*", "/api/v1/:path*"] };
