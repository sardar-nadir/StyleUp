/**
 * Response security headers for the browser-facing app (applied by
 * next.config.ts). The CSP is static, so it allows inline scripts for Next.js
 * hydration; a nonce-based CSP is a later hardening step (see backend/docs/security.md).
 */
export interface SecurityHeaderOptions {
  isDevelopment: boolean;
  /** Origin serving public media (images), e.g. a custom R2 domain. */
  mediaOrigin?: string;
  /** Origin that receives direct browser uploads (presigned R2 URLs). */
  uploadOrigin?: string;
}

const originOf = (value?: string) =>
  value ? new URL(value).origin : undefined;

export function buildContentSecurityPolicy({
  isDevelopment,
  mediaOrigin,
  uploadOrigin,
}: SecurityHeaderOptions): string {
  const media = [originOf(mediaOrigin)].filter((v): v is string => !!v);
  const upload = [originOf(uploadOrigin)].filter((v): v is string => !!v);

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...(isDevelopment ? ["'unsafe-eval'"] : []),
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", ...media],
    "media-src": ["'self'", "blob:", ...media],
    "font-src": ["'self'"],
    // API calls are same-origin (proxied to the backend); uploads go to R2.
    "connect-src": ["'self'", ...upload, ...(isDevelopment ? ["ws:"] : [])],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    ...(isDevelopment ? {} : { "upgrade-insecure-requests": [] }),
  };

  return Object.entries(directives)
    .map(([name, values]) => [name, ...values].join(" "))
    .join("; ");
}

export function buildSecurityHeaders(options: SecurityHeaderOptions) {
  return [
    {
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy(options),
    },
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains",
    },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(self), payment=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
}
