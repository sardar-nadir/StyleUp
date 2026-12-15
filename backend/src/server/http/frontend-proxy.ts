import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { getIPFromHeader } from "@better-auth/core/utils/ip";

import { getProxyEnv } from "@/config/env/server";
import { ForbiddenError, ServiceUnavailableError } from "@/shared/errors";

export const PROXY_HEADER = "x-styleup-proxy";
export const AUTH_IP_HEADER = "x-styleup-rate-ip";
export const UNKNOWN_CLIENT_IP = "0.0.0.0";
const MAX_AGE_MS = 30_000;

function signature(
  secret: string,
  request: Pick<Request, "method" | "url">,
  at: number,
  ip: string,
) {
  const { pathname, search } = new URL(request.url);
  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update(JSON.stringify([request.method, pathname, search, at, ip]))
    .digest();
}

export function verifyFrontendProxy(
  request: Pick<Request, "method" | "url" | "headers">,
  secret: string,
  now = Date.now(),
) {
  const header = request.headers.get(PROXY_HEADER);
  const match =
    header && /^(\d{13});([0-9a-f:.]{0,45});([0-9a-f]{64})$/i.exec(header);
  if (!match) throw new ForbiddenError();
  const [, time, ip, provided] = match;
  const at = Number(time);
  if (
    Math.abs(now - at) > MAX_AGE_MS ||
    !timingSafeEqual(
      Buffer.from(provided!, "hex"),
      signature(secret, request, at, ip!),
    )
  ) {
    throw new ForbiddenError();
  }
  return ip && isIP(ip)
    ? (getIPFromHeader(ip) ?? UNKNOWN_CLIENT_IP)
    : UNKNOWN_CLIENT_IP;
}

export function getFrontendClientIp(request: Request): string {
  const { STYLEUP_PROXY_SECRET, required } = getProxyEnv();
  if (STYLEUP_PROXY_SECRET)
    return verifyFrontendProxy(request, STYLEUP_PROXY_SECRET);
  if (required) throw new ServiceUnavailableError();
  return UNKNOWN_CLIENT_IP;
}
