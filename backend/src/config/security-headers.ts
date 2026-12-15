import { r2JurisdictionSchema, r2Origin } from "./r2-endpoint";

/**
 * Response security headers, applied to every route by next.config.ts.
 *
 * The CSP is static, so it must allow inline scripts for Next.js hydration.
 * Moving to a nonce-based CSP requires dynamic rendering for all pages; see
 * docs/security.md.
 */
export interface SecurityHeaderOptions {
  isDevelopment: boolean;
  r2AccountId?: string;
  r2Jurisdiction?: string;
  mediaBaseUrl?: string;
}

export function buildContentSecurityPolicy({
  isDevelopment,
  r2AccountId,
  r2Jurisdiction,
  mediaBaseUrl,
}: SecurityHeaderOptions): string {
  const media = mediaBaseUrl ? [new URL(mediaBaseUrl).origin] : [];
  // Presigned uploads go straight from the browser to R2.
  const jurisdiction = r2JurisdictionSchema.safeParse(r2Jurisdiction);
  const upload =
    r2AccountId && /^[a-z0-9]+$/i.test(r2AccountId) && jurisdiction.success
      ? [r2Origin(r2AccountId, jurisdiction.data)]
      : [];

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
    // Location-based discovery needs geolocation on our own origin.
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(self), payment=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
}
