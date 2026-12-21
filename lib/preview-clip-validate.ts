import { normalizePreviewClipMeta, type PreviewMode } from "@/lib/previewClip";

/** Clamp + normalize preview clip fields onto upload metadata. Mutates a copy. */
export function applyPreviewClipValidation(
  metadata: Record<string, unknown>,
  kind: string,
): {
  metadata: Record<string, unknown>;
  clip: { preview_mode: PreviewMode; preview_start_sec: number; duration_sec: number | null };
  applied: boolean;
} {
  const next = { ...metadata };
  if (kind !== "beat" && kind !== "pack" && kind !== "vault") {
    return {
      metadata: next,
      clip: { preview_mode: "first45", preview_start_sec: 0, duration_sec: null },
      applied: false,
    };
  }

  // Legacy: some rows stored layers toggle as boolean preview_mode.
  if (next.preview_mode === true) {
    next.preview_mode_enabled = true;
  }

  const clip = normalizePreviewClipMeta(next);
  next.preview_mode = clip.preview_mode;
  next.preview_start_sec = clip.preview_start_sec;
  if (clip.duration_sec != null) next.duration_sec = clip.duration_sec;
  else delete next.duration_sec;

  return { metadata: next, clip, applied: true };
}

export function previewClipChanged(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
): boolean {
  const a = normalizePreviewClipMeta(before ?? {});
  const b = normalizePreviewClipMeta(after ?? {});
  return (
    a.preview_mode !== b.preview_mode ||
    a.preview_start_sec !== b.preview_start_sec ||
    a.duration_sec !== b.duration_sec
  );
}
