import type { MetadataRoute } from "next";
import { getConfiguredSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  const base = getConfiguredSiteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/studio", "/account", "/settings", "/profile", "/bookings"],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
