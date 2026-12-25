import { CLIP_PACKAGES, LICENSES, PACKAGES, VIDEO_PACKAGES } from "@/lib/catalog";
import { DEFAULT_FAQS, packagesFromStatic } from "@/lib/site-cms";
import { loadStorefrontCatalog } from "@/lib/storefront-catalog";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import {
  applyPublicVisibilityFilterNoStatus,
  filterPubliclyVisible,
  withOptionalVisibility,
} from "@/lib/visibility";

export type HomeCarouselItem = {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  imageUrl: string | null;
  kind: "preview" | "beat" | "pack" | "service";
};

export type HomeTestimonial = {
  id: string;
  quote: string;
  name: string;
  source: "reaction" | "qa" | "case";
};

export type HomeHighlights = {
  stats: {
    beats: number;
    packs: number;
    previews: number;
    publicReactions: number;
    faqs: number;
    packages: number;
  };
  carousel: HomeCarouselItem[];
  testimonials: HomeTestimonial[];
};

function client() {
  return createServiceRoleClient() ?? createAdminClient();
}

function isPlaceholderTitle(title: string) {
  return /^(test|untitled|asdf)$/i.test(title.trim());
}

function usableQuote(text: string) {
  const quote = text.replace(/\s+/g, " ").trim();
  if (quote.length < 40) return "";
  if (/^(test|text)\b/i.test(quote)) return "";
  return quote.slice(0, 280);
}

function serviceFallback(): HomeCarouselItem[] {
  const video = VIDEO_PACKAGES.find((item) => item.id === "edit-grade");
  const mix = PACKAGES.find((item) => item.id === "stem") ?? PACKAGES[0];
  const items: HomeCarouselItem[] = [];
  if (video) {
    items.push({
      id: `service-${video.id}`,
      title: video.name,
      subtitle: `${video.summary} · $${video.price.toFixed(2)}`,
      href: "/book?tab=video",
      imageUrl: null,
      kind: "service",
    });
  }
  if (mix) {
    items.push({
      id: `service-${mix.id}`,
      title: mix.name,
      subtitle: `${mix.summary} · $${mix.price.toFixed(2)}`,
      href: "/book?tab=mix",
      imageUrl: null,
      kind: "service",
    });
  }
  for (const item of CLIP_PACKAGES) {
    items.push({
      id: `service-${item.id}`,
      title: item.name,
      subtitle: `${item.summary} · $${item.price.toFixed(2)}`,
      href: "/book?tab=video",
      imageUrl: null,
      kind: "service",
    });
  }
  items.push({
    id: "service-beats",
    title: "Beat leases",
    subtitle: `Basic $${LICENSES[0]?.price.toFixed(2)} · Premium $${LICENSES[1]?.price.toFixed(2)} · Exclusive $${LICENSES[2]?.price.toFixed(2)}`,
    href: "/vault?tab=beats",
    imageUrl: null,
    kind: "service",
  });
  return items;
}

export async function loadHomeHighlights(): Promise<HomeHighlights> {
  const catalog = await loadStorefrontCatalog().catch(() => ({ beats: [], packs: [], photos: [] }));
  const beats = catalog.beats.filter((beat) => !isPlaceholderTitle(beat.title));
  const packs = catalog.packs.filter((pack) => !isPlaceholderTitle(pack.title));

  const carousel: HomeCarouselItem[] = [];
  const testimonials: HomeTestimonial[] = [];
  let previewCount = 0;
  let publicReactions = 0;
  let faqCount = 0;
  let packageCount = 0;

  const admin = client();
  if (!admin) {
    faqCount = DEFAULT_FAQS.length;
    packageCount = packagesFromStatic().filter((pkg) => pkg.is_active).length;
  } else {
    const previewResult = await withOptionalVisibility({
      withVisibility: () =>
        applyPublicVisibilityFilterNoStatus(
          admin
            .from("video_previews")
            .select("id,title,category,thumbnail_url,og_image_url,case_result,is_featured,is_hidden,hidden_at,deleted_at")
            .eq("is_featured", true)
            .order("sort_order", { ascending: true })
            .limit(24),
        ),
      withoutVisibility: () =>
        admin
          .from("video_previews")
          .select("id,title,category,thumbnail_url,og_image_url,case_result,is_featured")
          .eq("is_featured", true)
          .order("sort_order", { ascending: true })
          .limit(24),
    });
    const previews = filterPubliclyVisible(previewResult.data ?? []).filter(
      (row) => typeof row.title === "string" && !isPlaceholderTitle(row.title),
    );
    previewCount = previews.length;
    for (const row of previews) {
      carousel.push({
        id: `preview-${row.id}`,
        title: String(row.title),
        subtitle: typeof row.category === "string" && row.category ? row.category : "Video preview",
        href: "/book?tab=video",
        imageUrl:
          (typeof row.thumbnail_url === "string" && row.thumbnail_url) ||
          (typeof row.og_image_url === "string" && row.og_image_url) ||
          null,
        kind: "preview",
      });
      const quote = typeof row.case_result === "string" ? usableQuote(row.case_result) : "";
      if (quote) {
        testimonials.push({
          id: `case-${row.id}`,
          quote,
          name: String(row.title),
          source: "case",
        });
      }
    }

    const reactionResult = await withOptionalVisibility({
      withVisibility: () =>
        applyPublicVisibilityFilterNoStatus(
          admin
            .from("reactions")
            .select("id,artist_name,track_title,bio,consent_public,is_hidden,hidden_at,deleted_at")
            .eq("consent_public", true)
            .order("created_at", { ascending: false })
            .limit(24),
        ),
      withoutVisibility: () =>
        admin
          .from("reactions")
          .select("id,artist_name,track_title,bio,consent_public")
          .eq("consent_public", true)
          .order("created_at", { ascending: false })
          .limit(24),
    });
    const reactions = filterPubliclyVisible(reactionResult.data ?? []);
    publicReactions = reactions.length;
    for (const row of reactions) {
      const quote = typeof row.bio === "string" ? usableQuote(row.bio) : "";
      if (!quote) continue;
      const name =
        (typeof row.artist_name === "string" && row.artist_name.trim()) ||
        (typeof row.track_title === "string" && row.track_title.trim()) ||
        "Public reaction";
      if (isPlaceholderTitle(name)) continue;
      testimonials.push({
        id: `reaction-${row.id}`,
        quote,
        name,
        source: "reaction",
      });
    }

    const qaResult = await withOptionalVisibility({
      withVisibility: () =>
        applyPublicVisibilityFilterNoStatus(
          admin
            .from("qa_questions")
            .select("id,author_name,answer,show_name,is_hidden,hidden_at,deleted_at")
            .not("answer", "is", null)
            .order("answered_at", { ascending: false })
            .limit(12),
        ),
      withoutVisibility: () =>
        admin
          .from("qa_questions")
          .select("id,author_name,answer,show_name")
          .not("answer", "is", null)
          .order("answered_at", { ascending: false })
          .limit(12),
    });
    for (const row of filterPubliclyVisible(qaResult.data ?? [])) {
      const quote = typeof row.answer === "string" ? usableQuote(row.answer) : "";
      if (!quote) continue;
      const name =
        row.show_name === true && typeof row.author_name === "string" && row.author_name.trim()
          ? row.author_name.trim()
          : "Answered Q&A";
      testimonials.push({
        id: `qa-${row.id}`,
        quote,
        name,
        source: "qa",
      });
    }

    const { count: faqs } = await admin
      .from("faqs")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true);
    faqCount = faqs ?? 0;

    const { count: packages } = await admin
      .from("service_packages")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true);
    packageCount = packages ?? 0;
  }

  for (const beat of beats.slice(0, 8)) {
    carousel.push({
      id: `beat-${beat.id}`,
      title: beat.title,
      subtitle: [beat.genre, beat.bpm ? `${beat.bpm} BPM` : "", beat.key].filter(Boolean).join(" · "),
      href: "/vault?tab=beats",
      imageUrl: beat.coverUrl ?? null,
      kind: "beat",
    });
  }
  for (const pack of packs.slice(0, 6)) {
    carousel.push({
      id: `pack-${pack.id}`,
      title: pack.title,
      subtitle: pack.kind === "vault" ? "Vault drop" : "Sample pack",
      href: "/#packs",
      imageUrl: pack.coverUrl ?? null,
      kind: "pack",
    });
  }

  return {
    stats: {
      beats: beats.length,
      packs: packs.length,
      previews: previewCount,
      publicReactions,
      faqs: faqCount,
      packages: packageCount,
    },
    carousel: carousel.length ? carousel : serviceFallback(),
    testimonials: testimonials.slice(0, 6),
  };
}
