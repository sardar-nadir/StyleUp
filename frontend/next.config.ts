import type { NextConfig } from "next";

import { buildSecurityHeaders } from "./src/config/security-headers";

const isProduction = process.env.NODE_ENV === "production";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: { qualities: [75, 90] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The profile is the GlowID page itself; old links still find it.
  async redirects() {
    return [
      { source: "/account/:path*", destination: "/glowid", permanent: false },
      // Notifications open from the header's bell, not on a page of their own.
      { source: "/notifications", destination: "/glowfeed", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: buildSecurityHeaders({
          isDevelopment: !isProduction,
          mediaOrigin: process.env.NEXT_PUBLIC_MEDIA_BASE_URL,
          uploadOrigin: process.env.NEXT_PUBLIC_UPLOAD_ORIGIN,
        }),
      },
      {
        source: "/reset-password",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
};

export default nextConfig;
