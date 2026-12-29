import { createHmac } from "node:crypto";
import { isIP } from "node:net";

import { NextResponse, type NextRequest } from "next/server";

import { apiErrorResponse } from "@/lib/api-error-response";

export function proxy(request: NextRequest) {
  const target = process.env.BACKEND_INTERNAL_URL;
  // eslint-disable-next-line no-restricted-syntax -- Vercel runtime metadata is server-side here.
  const onVercel = process.env.VERCEL === "1";
  // eslint-disable-next-line no-restricted-syntax -- Server-only Next.js proxy entrypoint.
  const secret = process.env.STYLEUP_PROXY_SECRET;
  // eslint-disable-next-line no-restricted-syntax -- Server-only Next.js proxy entrypoint.
  const trustPlatformIp = process.env.STYLEUP_TRUST_VERCEL_IP === "true";
  const upstream = new URL(target || "http://localhost:3001");
  if (
    (onVercel && (!target || !secret || upstream.protocol !== "https:")) ||
    (secret && !/^[0-9a-f]{64}$/i.test(secret)) ||
    !["http:", "https:"].includes(upstream.protocol) ||
    upstream.username ||
    upstream.password
  ) {
    return apiErrorResponse(
      503,
      "SERVICE_UNAVAILABLE",
      "Service temporarily unavailable",
    );
  }

  const { pathname, search, searchParams } = request.nextUrl;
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

  upstream.pathname = pathname;
  upstream.search = search;
  const headers = new Headers(request.headers);
  const platformIp =
    onVercel && trustPlatformIp
      ? (headers.get("x-vercel-forwarded-for")?.trim() ?? "")
      : "";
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

  if (secret) {
    const ip =
      /^[0-9a-f:.]{1,45}$/i.test(platformIp) && isIP(platformIp)
        ? platformIp
        : "";
    const at = Date.now();
    const signature = createHmac("sha256", Buffer.from(secret, "hex"))
      .update(
        JSON.stringify([
          request.method,
          upstream.pathname,
          upstream.search,
          at,
          ip,
        ]),
      )
      .digest("hex");
    headers.set("x-styleup-proxy", `${at};${ip};${signature}`);
  }
  return NextResponse.rewrite(upstream, { request: { headers } });
}

export const config = { matcher: ["/api/auth/:path*", "/api/v1/:path*"] };
