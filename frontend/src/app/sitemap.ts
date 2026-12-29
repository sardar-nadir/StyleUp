import type { MetadataRoute } from "next";

import { siteOrigin } from "@/config/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/about", "/contact"].map((path) => ({
    url: new URL(path, siteOrigin).href,
  }));
}
