import { createHmac } from "node:crypto";

import { PROXY_HEADER } from "@/server/http/frontend-proxy";

export function attestTestRequest(
  headers: Headers,
  method: string,
  url: string,
  ip = "",
) {
  const secret = process.env.STYLEUP_PROXY_SECRET;
  if (!secret) return;
  const { pathname, search } = new URL(url);
  const at = Date.now();
  const signature = createHmac("sha256", Buffer.from(secret, "hex"))
    .update(JSON.stringify([method, pathname, search, at, ip]))
    .digest("hex");
  headers.set(PROXY_HEADER, `${at};${ip};${signature}`);
}
