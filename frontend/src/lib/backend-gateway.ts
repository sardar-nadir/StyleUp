import "server-only";

import { createHmac } from "node:crypto";
import { isIP } from "node:net";

/** Used by the API gateway and server-rendered pages that check the session. */
export function backendGateway(
  pathname: string,
  { method = "GET", search = "", platformIp = "" } = {},
) {
  const target = process.env.BACKEND_INTERNAL_URL;
  const address = target || "http://localhost:3001";
  // eslint-disable-next-line no-restricted-syntax -- This module only runs on the server.
  const onVercel = process.env.VERCEL === "1";
  // eslint-disable-next-line no-restricted-syntax -- Dedicated server-side gateway credential.
  const secret = process.env.STYLEUP_PROXY_SECRET;
  if (!URL.canParse(address)) return null;
  const upstream = new URL(address);
  if (
    (onVercel && (!target || !secret || upstream.protocol !== "https:")) ||
    (secret && !/^[0-9a-f]{64}$/i.test(secret)) ||
    !["http:", "https:"].includes(upstream.protocol) ||
    upstream.username ||
    upstream.password
  )
    return null;

  upstream.pathname = pathname;
  upstream.search = search;
  if (!secret) return { upstream };

  const ip =
    /^[0-9a-f:.]{1,45}$/i.test(platformIp) && isIP(platformIp)
      ? platformIp
      : "";
  const at = Date.now();
  const signature = createHmac("sha256", Buffer.from(secret, "hex"))
    .update(
      JSON.stringify([method, upstream.pathname, upstream.search, at, ip]),
    )
    .digest("hex");
  return { upstream, assertion: `${at};${ip};${signature}` };
}
