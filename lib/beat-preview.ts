import { ALLOWED_AUDIO_EXT, fileExtension } from "@/lib/safe-upload";
import { publicUrlForKey } from "@/lib/r2";

/** True when an R2 object key looks like streamable preview audio (not a zip/master archive). */
export function isStreamableAudioKey(key: string | null | undefined): boolean {
  const normalized = (key || "").trim().replace(/^\/+/, "");
  if (!normalized || normalized.includes("..")) return false;
  const ext = fileExtension(normalized);
  return (ALLOWED_AUDIO_EXT as readonly string[]).includes(ext);
}

export type BeatPreviewSource = {
  /** Stored / derived preview URL (`/api/media/…`, `r2://…`, or https). */
  previewUrl: string | null;
  /** R2 key used for resolvePlayableUrl (allowlisted → `/api/media`, else signed GET). */
  previewKey: string | null;
  /** True when we fell back to the primary upload as the storefront preview. */
  fromPrimary: boolean;
};

/**
 * Resolve storefront preview for a beat upload.
 * Prefer explicit preview fields; when missing, a streamable primary `r2_key` counts as the
 * preview (OCC copy: "Full Mix preview optional if primary is preview").
 * Archives / non-audio primaries never become previews — those need a separate preview file.
 */
export function resolveBeatPreviewSource(row: {
  preview_url?: string | null;
  r2_key?: string | null;
  metadata?: Record<string, unknown> | null;
}): BeatPreviewSource {
  const meta = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
  const explicitKey =
    typeof meta.preview_r2_key === "string" && meta.preview_r2_key.trim()
      ? meta.preview_r2_key.trim().replace(/^\/+/, "")
      : null;
  const previewUrl = typeof row.preview_url === "string" && row.preview_url.trim() ? row.preview_url.trim() : null;

  if (explicitKey || previewUrl) {
    return {
      previewUrl,
      previewKey: explicitKey,
      fromPrimary: Boolean(explicitKey && row.r2_key && explicitKey === row.r2_key.replace(/^\/+/, "")),
    };
  }

  const primary = typeof row.r2_key === "string" ? row.r2_key.trim().replace(/^\/+/, "") : "";
  if (primary && isStreamableAudioKey(primary)) {
    return {
      previewUrl: publicUrlForKey(primary) || `r2://${primary}`,
      previewKey: primary,
      fromPrimary: true,
    };
  }

  return { previewUrl: null, previewKey: null, fromPrimary: false };
}

/**
 * When creating/updating a beat with no separate preview upload, tag streamable primary
 * audio as the preview so the security trigger keeps `preview_url` and the catalog can play it.
 */
export function applyPrimaryAsPreviewMetadata(input: {
  kind: string;
  fileKey: string | null | undefined;
  previewKey: string | null | undefined;
  previewUrl: string | null | undefined;
  metadata: Record<string, unknown>;
}): { metadata: Record<string, unknown>; previewKey: string; previewUrl: string | null } {
  const metadata = { ...input.metadata };
  let previewKey = (input.previewKey || "").trim();
  let previewUrl = (input.previewUrl || "").trim() || null;

  if (input.kind === "beat" && !previewKey) {
    const fileKey = (input.fileKey || "").trim().replace(/^\/+/, "");
    if (fileKey && isStreamableAudioKey(fileKey)) {
      previewKey = fileKey;
      metadata.preview_r2_key = fileKey;
      previewUrl = previewUrl || publicUrlForKey(fileKey) || `r2://${fileKey}`;
    }
  } else if (previewKey) {
    metadata.preview_r2_key = previewKey;
  }

  return { metadata, previewKey, previewUrl };
}
