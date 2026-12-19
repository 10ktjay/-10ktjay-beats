import type { MetadataRoute } from "next";
import { getConfiguredSiteUrl } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = getConfiguredSiteUrl();
  const paths = [
    "",
    "/react",
    "/book",
    "/mixing",
    "/services",
    "/members",
    "/studio",
    "/licensing",
    "/privacy",
    "/terms",
    "/contact",
    "/refund-policy",
    "/dmca",
  ];

  return paths.map((path) => ({
    url: path ? `${base}${path}` : base,
    lastModified: new Date(),
    changeFrequency: path === "" || path === "/react" ? "daily" : "weekly",
    priority: path === "" ? 1 : 0.7,
  }));
}
