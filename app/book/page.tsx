import type { Metadata } from "next";
import { Suspense } from "react";
import { BookStudio } from "@/components/book-studio";
import { BRAND_NAME } from "@/lib/brand";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

const FALLBACK_DESCRIPTION =
  "Book mixing & mastering or remote video editing, visualizers, and short-form clips with 10K UNDERGROUNDMIX.";

export async function generateMetadata(): Promise<Metadata> {
  const client = (await createClientOrNull()) ?? createAdminClient();
  if (!client) {
    return {
      title: "Book Me",
      description: FALLBACK_DESCRIPTION,
    };
  }

  const { data } = await client
    .from("video_previews")
    .select("title,og_title,og_description,og_image_url,thumbnail_url,is_featured")
    .eq("is_featured", true)
    .order("sort_order", { ascending: true })
    .limit(1)
    .maybeSingle();

  const title = data?.og_title || data?.title || "Book Me";
  const description = data?.og_description || FALLBACK_DESCRIPTION;
  const image = data?.og_image_url || data?.thumbnail_url || "/brand/logo-full.png";

  return {
    title: title === "Book Me" ? "Book Me" : `${title} · Book Me`,
    description,
    openGraph: {
      title: `${title} · ${BRAND_NAME}`,
      description,
      images: [{ url: image, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} · ${BRAND_NAME}`,
      description,
      images: [image],
    },
  };
}

export default function BookPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-16 text-sm text-muted">Loading booking…</div>}>
      <BookStudio />
    </Suspense>
  );
}
