import type { Metadata } from "next";
import { Suspense } from "react";
import { BookStudio } from "@/components/book-studio";
import { BRAND_NAME } from "@/lib/brand";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

const FALLBACK_DESCRIPTION =
  "Book mixing & mastering, video editing, visualizers, and video clips with 10K UNDERGROUNDMIX.";

export async function generateMetadata(): Promise<Metadata> {
  const client = (await createClientOrNull()) ?? createAdminClient();
  let image = "/brand/logo-full.png";
  if (client) {
    const { data } = await client
      .from("video_previews")
      .select("og_image_url,thumbnail_url,is_featured")
      .eq("is_featured", true)
      .order("sort_order", { ascending: true })
      .limit(1)
      .maybeSingle();
    image = data?.og_image_url || data?.thumbnail_url || image;
  }

  return {
    title: "Book Me",
    description: FALLBACK_DESCRIPTION,
    openGraph: {
      title: `Book Me · ${BRAND_NAME}`,
      description: FALLBACK_DESCRIPTION,
      images: [{ url: image, alt: "Book Me" }],
    },
    twitter: {
      card: "summary_large_image",
      title: `Book Me · ${BRAND_NAME}`,
      description: FALLBACK_DESCRIPTION,
      images: [image],
    },
  };
}

export default function BookPage() {
  return (
    <div className="book-studio-page">
      <div className="book-studio-page-bg" aria-hidden="true">
        {/* Decorative page backdrop; CSS overlay keeps booking copy readable. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/book-studio-bg.jpg" alt="" className="book-studio-page-bg-img" />
        <div className="book-studio-page-overlay" />
      </div>
      <div className="book-studio-page-content">
        <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-16 text-sm text-muted">Loading booking…</div>}>
          <BookStudio />
        </Suspense>
      </div>
    </div>
  );
}
