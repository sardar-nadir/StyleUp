import type { NextConfig } from "next";

import { buildSecurityHeaders } from "./src/config/security-headers";

const isProduction = process.env.NODE_ENV === "production";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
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
    ];
  },
};

export default nextConfig;
