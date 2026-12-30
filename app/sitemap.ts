import type { MetadataRoute } from "next";
import { getConfiguredSiteUrl } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = getConfiguredSiteUrl();
  const paths: Array<{ path: string; changeFrequency: "daily" | "weekly"; priority: number }> = [
    { path: "", changeFrequency: "daily", priority: 1 },
    { path: "/vault", changeFrequency: "daily", priority: 0.95 },
    { path: "/merch", changeFrequency: "weekly", priority: 0.7 },
    { path: "/react", changeFrequency: "daily", priority: 0.8 },
    { path: "/reactions/movies-tv", changeFrequency: "daily", priority: 0.75 },
    { path: "/qa", changeFrequency: "daily", priority: 0.7 },
    { path: "/story-times", changeFrequency: "daily", priority: 0.7 },
    { path: "/anon-stories", changeFrequency: "daily", priority: 0.7 },
    { path: "/book", changeFrequency: "weekly", priority: 0.9 },
    { path: "/members", changeFrequency: "weekly", priority: 0.7 },
    { path: "/licensing", changeFrequency: "weekly", priority: 0.9 },
    { path: "/privacy", changeFrequency: "weekly", priority: 0.4 },
    { path: "/terms", changeFrequency: "weekly", priority: 0.4 },
    { path: "/contact", changeFrequency: "weekly", priority: 0.6 },
    { path: "/newsletter", changeFrequency: "weekly", priority: 0.5 },
    { path: "/refund-policy", changeFrequency: "weekly", priority: 0.5 },
    { path: "/agreement", changeFrequency: "weekly", priority: 0.4 },
    { path: "/dmca", changeFrequency: "weekly", priority: 0.5 },
  ];

  return paths.map(({ path, changeFrequency, priority }) => ({
    url: path ? `${base}${path}` : base,
    lastModified: new Date(),
    changeFrequency,
    priority,
  }));
}
