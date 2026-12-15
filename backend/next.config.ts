import type { NextConfig } from "next";

import { buildSecurityHeaders } from "./src/config/security-headers";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Evaluated at build time: rebuild after changing the R2 variables.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: buildSecurityHeaders({
          isDevelopment: process.env.NODE_ENV === "development",
          r2AccountId: process.env.R2_ACCOUNT_ID,
          r2Jurisdiction: process.env.R2_JURISDICTION,
          mediaBaseUrl: process.env.R2_PUBLIC_BASE_URL,
        }),
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
