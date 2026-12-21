import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizePreviewClipMeta } from "@/lib/previewClip";

/** Upsert the `beats` catalog row from an uploads beat so checkout/table IDs stay in sync. */
export async function syncBeatFromUpload(
  admin: SupabaseClient,
  row: {
    title: string;
    status: string;
    cover_url?: string | null;
    preview_url?: string | null;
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

  const { error } = await admin.from("beats").upsert(
    {
      title,
      slug,
      genre: String(meta.genre ?? "Trap"),
      mood: String(meta.mood ?? "Dark"),
      bpm: Number(meta.bpm) || 140,
      key: String(meta.key ?? "Am"),
      price_basic: Number(meta.price_basic) || 29.99,
      price_premium: Number(meta.price_premium) || 99.99,
      price_exclusive: Number(meta.price_exclusive) || 499,
      cover_url: row.cover_url ?? null,
      preview_url: row.preview_url ?? null,
      is_published: true,
      sort_order: Math.floor(Date.now() / 1000),
      preview_start_sec: clip.preview_start_sec,
      preview_mode: clip.preview_mode,
    },
    { onConflict: "slug" },
  );

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
