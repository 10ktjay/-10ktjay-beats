import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveBeatPreviewSource } from "@/lib/beat-preview";
import { DEFAULT_LICENSE_PRICES } from "@/lib/catalog";
import { normalizePreviewClipMeta } from "@/lib/previewClip";

function isMissingPreviewClipColumn(message: string) {
  const lower = message.toLowerCase();
  const missing =
    lower.includes("does not exist") ||
    lower.includes("could not find") ||
    lower.includes("schema cache") ||
    lower.includes("unknown column");
  return (
    missing &&
    (lower.includes("preview_start_sec") || lower.includes("preview_mode"))
  );
}

/** Upsert the `beats` catalog row from an uploads beat so checkout/table IDs stay in sync. */
export async function syncBeatFromUpload(
  admin: SupabaseClient,
  row: {
    title: string;
    status: string;
    cover_url?: string | null;
    preview_url?: string | null;
    r2_key?: string | null;
    metadata?: Record<string, unknown> | null;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (row.status !== "published") {
    return { ok: true };
  }

  const meta = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
  const title = row.title.trim() || "Untitled Beat";
  const slug =
    title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `beat-${Date.now()}`;
  const clip = normalizePreviewClipMeta(meta);
  const preview = resolveBeatPreviewSource({
    preview_url: row.preview_url,
    r2_key: row.r2_key,
    metadata: meta,
  });

  const corePayload = {
    title,
    slug,
    genre: String(meta.genre ?? "Trap"),
    mood: String(meta.mood ?? "Dark"),
    bpm: Number(meta.bpm) || 140,
    key: String(meta.key ?? "Am"),
    price_basic: Number(meta.price_basic) || DEFAULT_LICENSE_PRICES.basic,
    price_premium: Number(meta.price_premium) || DEFAULT_LICENSE_PRICES.premium,
    price_exclusive: Number(meta.price_exclusive) || DEFAULT_LICENSE_PRICES.exclusive,
    cover_url: row.cover_url ?? null,
    preview_url: preview.previewUrl,
    is_published: true,
    sort_order: Math.floor(Date.now() / 1000),
  };

  const withClip = {
    ...corePayload,
    preview_start_sec: clip.preview_start_sec,
    preview_mode: clip.preview_mode,
  };

  const first = await admin.from("beats").upsert(withClip, { onConflict: "slug" });
  if (!first.error) return { ok: true };

  if (isMissingPreviewClipColumn(first.error.message)) {
    console.error(
      "[sync-beat] preview clip columns missing — upserting without them:",
      first.error.message,
    );
    const retry = await admin.from("beats").upsert(corePayload, { onConflict: "slug" });
    if (retry.error) {
      console.error("[sync-beat]", retry.error.message);
      return { ok: false, error: retry.error.message };
    }
    return { ok: true };
  }

  console.error("[sync-beat]", first.error.message);
  return { ok: false, error: first.error.message };
}
