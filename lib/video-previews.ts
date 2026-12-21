export const VIDEO_PREVIEW_CATEGORIES = ["clip", "visualizer", "edit"] as const;
export type VideoPreviewCategory = (typeof VIDEO_PREVIEW_CATEGORIES)[number];

export const VIDEO_ASPECTS = ["9:16", "16:9"] as const;
export type VideoAspect = (typeof VIDEO_ASPECTS)[number];

export type VideoPreview = {
  id: string;
  title: string;
  category: VideoPreviewCategory;
  aspect_ratio: VideoAspect;
  video_url: string;
  thumbnail_url: string | null;
  is_featured: boolean;
  sort_order?: number;
  created_at: string;
  case_format?: string | null;
  case_deliverables?: string | null;
  case_turnaround?: string | null;
  case_result?: string | null;
  og_title?: string | null;
  og_description?: string | null;
  og_image_url?: string | null;
  is_hidden?: boolean | null;
  hidden_at?: string | null;
  deleted_at?: string | null;
};

export type CaseStudyTags = {
  format?: string | null;
  deliverables?: string | null;
  turnaround?: string | null;
  result?: string | null;
};

export function caseStudyFromPreview(preview: VideoPreview): CaseStudyTags {
  return {
    format: preview.case_format?.trim() || null,
    deliverables: preview.case_deliverables?.trim() || null,
    turnaround: preview.case_turnaround?.trim() || null,
    result: preview.case_result?.trim() || null,
  };
}

export function hasCaseStudyTags(tags: CaseStudyTags) {
  return Boolean(tags.format || tags.deliverables || tags.turnaround || tags.result);
}

export function categoryLabel(category: VideoPreviewCategory) {
  if (category === "clip") return "Short-Form Clip";
  if (category === "visualizer") return "Visualizer / Lyric";
  return "Edit & Color Grade";
}

export function packageIdForCategory(category: VideoPreviewCategory) {
  if (category === "clip") return "clip-single";
  if (category === "visualizer") return "visualizer";
  return "edit-grade";
}

export function defaultAspectForCategory(category: VideoPreviewCategory): VideoAspect {
  return category === "clip" ? "9:16" : "16:9";
}

export type EmbedKind = "youtube" | "direct" | "external";

export function classifyVideoUrl(url: string): { kind: EmbedKind; embedUrl: string | null } {
  const trimmed = url.trim();
  if (!trimmed) return { kind: "external", embedUrl: null };

  const yt =
    trimmed.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{6,})/) ??
    null;
  if (yt?.[1]) {
    return { kind: "youtube", embedUrl: `https://www.youtube.com/embed/${yt[1]}?rel=0&modestbranding=1` };
  }

  if (
    /\.(mp4|webm|ogg)(\?|$)/i.test(trimmed) ||
    trimmed.includes("/api/media/") ||
    trimmed.includes("r2.dev") ||
    trimmed.includes("cloudflarestorage")
  ) {
    return { kind: "direct", embedUrl: trimmed };
  }

  return { kind: "external", embedUrl: trimmed };
}

export function isVideoPreviewCategory(value: string): value is VideoPreviewCategory {
  return (VIDEO_PREVIEW_CATEGORIES as readonly string[]).includes(value);
}

export function isVideoAspect(value: string): value is VideoAspect {
  return (VIDEO_ASPECTS as readonly string[]).includes(value);
}
