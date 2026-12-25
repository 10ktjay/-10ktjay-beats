import type { Metadata } from "next";
import { BRAND_NAME } from "@/lib/brand";
import { getConfiguredSiteUrl } from "@/lib/site-url";

export function communityPageMetadata(input: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  const url = `${getConfiguredSiteUrl()}${input.path}`;
  const ogTitle = `${input.title} · ${BRAND_NAME}`;
  return {
    title: input.title,
    description: input.description,
    alternates: { canonical: input.path },
    openGraph: {
      type: "website",
      url,
      siteName: BRAND_NAME,
      title: ogTitle,
      description: input.description,
      images: [{ url: "/brand/logo-full.png", width: 1200, height: 1200, alt: BRAND_NAME }],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: input.description,
      images: ["/brand/logo-full.png"],
    },
  };
}
