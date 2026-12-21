import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import { sectionSecsFromMeta } from "@/lib/audio-sections";
import { resolveBeatPreviewSource } from "@/lib/beat-preview";
import { normalizePreviewClipMeta } from "@/lib/previewClip";
import { mapBeatRow } from "@/lib/supabase/mappers";
import type { BeatRow } from "@/lib/supabase/types";
import { publicUrlForKey, resolvePlayableUrl } from "@/lib/r2";
import type { Beat, StorefrontPack, StorefrontPhoto } from "@/lib/types";
import {
  applyPublicVisibilityFilter,
  applyPublicVisibilityFilterNoStatus,
  filterPubliclyVisible,
  withOptionalVisibility,
  type VisibilityRow,
} from "@/lib/visibility";

export type StorefrontCatalog = {
  beats: Beat[];
  packs: StorefrontPack[];
  photos: StorefrontPhoto[];
};

type UploadRow = {
  id: string;
  kind: string;
  title: string;
  metadata: Record<string, unknown> | null;
  r2_key: string | null;
  cover_url: string | null;
  preview_url: string | null;
  status: string;
  sort_order: number | null;
  created_at: string;
} & VisibilityRow;

function catalogClient() {
  return createServiceRoleClient() ?? createAdminClient();
}

/** PostgREST / Postgres missing-column or missing-relation errors. */
function isSchemaLagError(message: string | null | undefined) {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("does not exist") ||
    lower.includes("could not find") ||
    lower.includes("schema cache") ||
    lower.includes("unknown column")
  );
}

function metaNumber(meta: Record<string, unknown> | null | undefined, key: string, fallback: number) {
  const value = meta?.[key];
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function metaString(meta: Record<string, unknown> | null | undefined, key: string, fallback: string) {
  const value = meta?.[key];
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

async function resolveAudio(urlOrKey: string | null | undefined, r2Key?: string | null) {
  const resolved = await resolvePlayableUrl(urlOrKey, r2Key);
  return resolved || "";
}

function optionalMetaPrice(meta: Record<string, unknown>, key: string): number | null {
  const n = metaNumber(meta, key, NaN);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function beatFromUpload(
  row: UploadRow,
  audio: string,
  layersAudio: string | null,
  coverUrl: string | null,
  clubAudio: string | null = null,
  vocalAudio: string | null = null,
): Beat | null {
  if (!audio) return null;
  const meta = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
  const genre = metaString(meta, "genre", "Trap");
  const mood = metaString(meta, "mood", "Dark");
  const previewModeEnabled =
    meta.preview_mode_enabled === true ||
    meta.preview_mode === true /* legacy boolean */ ||
    Boolean(layersAudio);
  const marks = sectionSecsFromMeta(meta);
  const clip = normalizePreviewClipMeta(meta);
  return {
    id: `upload-${row.id}`,
    title: row.title.trim() || "Untitled Beat",
    style: genre,
    genre,
    mood,
    bpm: metaNumber(meta, "bpm", 140),
    key: metaString(meta, "key", "Am"),
    tags: [genre, mood].filter(Boolean),
    audio,
    layersAudio,
    clubAudio,
    vocalAudio,
    previewModeEnabled: previewModeEnabled && Boolean(layersAudio),
    previewStartSec: clip.preview_start_sec,
    previewWindowMode: clip.preview_mode,
    durationSec: clip.duration_sec,
    introSec: marks.introSec,
    hookSec: marks.hookSec,
    verseSec: marks.verseSec,
    coverUrl,
    gradient:
      coverUrl && coverUrl.startsWith("linear-gradient")
        ? coverUrl
        : "linear-gradient(145deg, #1a0a0c 0%, #881337 55%, #e11d48 140%)",
    publishedAt: (row.created_at || new Date().toISOString()).slice(0, 10),
    sortOrder: typeof row.sort_order === "number" ? row.sort_order : 0,
    priceBasic: optionalMetaPrice(meta, "price_basic"),
    pricePremium: optionalMetaPrice(meta, "price_premium"),
    priceExclusive: optionalMetaPrice(meta, "price_exclusive"),
    salePrice: optionalMetaPrice(meta, "sale_price"),
  };
}

/** Live storefront catalog from published uploads (+ beats table when present). Never returns demo placeholders. */
export async function loadStorefrontCatalog(): Promise<StorefrontCatalog> {
  const client = catalogClient();
  if (!client) {
    console.error("[storefront] No Supabase service-role client — catalog empty.");
    return { beats: [], packs: [], photos: [] };
  }

  // Core upload select first; sort_order / visibility columns optional if migrations lag.
  const uploadSelectWithOrder =
    "id,kind,title,metadata,r2_key,cover_url,preview_url,status,sort_order,created_at,is_hidden,hidden_at,deleted_at";
  const uploadSelectCore =
    "id,kind,title,metadata,r2_key,cover_url,preview_url,status,created_at";

  const uploadsResult = await withOptionalVisibility<UploadRow>({
    withVisibility: () =>
      applyPublicVisibilityFilter(
        client
          .from("uploads")
          .select(uploadSelectWithOrder)
          .eq("status", "published")
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: false })
          .limit(200),
      ),
    withoutVisibility: async () => {
      const ordered = await client
        .from("uploads")
        .select(uploadSelectCore + ",sort_order")
        .eq("status", "published")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false })
        .limit(200);
      if (!ordered.error) return ordered;
      console.error("[storefront:uploads]", ordered.error.message);
      return client
        .from("uploads")
        .select(uploadSelectCore)
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(200);
    },
  });

  if (uploadsResult.error) {
    console.error("[storefront:uploads]", uploadsResult.error);
  }
  if (uploadsResult.visibilityColumnMissing) {
    console.error(
      "[storefront:uploads] visibility columns missing — run PASTE_MEDIA_VISIBILITY.sql",
    );
  }

  const uploads = filterPubliclyVisible(uploadsResult.data);
  const beatUploads = uploads.filter((row) => row.kind === "beat");
  const packUploads = uploads.filter((row) => row.kind === "pack" || row.kind === "vault");
  const photoUploads = uploads.filter((row) => row.kind === "photo");

  const beatsFromUploads: Beat[] = [];
  for (const row of beatUploads) {
    const meta = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
    // Prefer explicit preview; streamable primary audio is allowed as preview (never zip masters).
    const preview = resolveBeatPreviewSource(row);
    const layersKey =
      (typeof meta.layers_preview_r2_key === "string" && meta.layers_preview_r2_key) ||
      (typeof meta.isolated_preview_r2_key === "string" && meta.isolated_preview_r2_key) ||
      null;
    const layersUrl =
      (typeof meta.layers_preview_url === "string" && meta.layers_preview_url) ||
      (typeof meta.isolated_preview_url === "string" && meta.isolated_preview_url) ||
      null;
    const clubKey =
      (typeof meta.club_preview_r2_key === "string" && meta.club_preview_r2_key) ||
      (typeof meta.stem_club_r2_key === "string" && meta.stem_club_r2_key) ||
      null;
    const vocalKey =
      (typeof meta.vocal_preview_r2_key === "string" && meta.vocal_preview_r2_key) ||
      (typeof meta.stem_vocal_r2_key === "string" && meta.stem_vocal_r2_key) ||
      null;
    const clubUrlRaw =
      (typeof meta.club_preview_url === "string" && meta.club_preview_url) ||
      (typeof meta.stem_club_url === "string" && meta.stem_club_url) ||
      null;
    const vocalUrlRaw =
      (typeof meta.vocal_preview_url === "string" && meta.vocal_preview_url) ||
      (typeof meta.stem_vocal_url === "string" && meta.stem_vocal_url) ||
      null;
    const audio = await resolveAudio(preview.previewUrl, preview.previewKey);
    const layersAudio = (await resolveAudio(layersUrl, layersKey)) || null;
    const clubAudio = (await resolveAudio(clubUrlRaw, clubKey)) || null;
    const vocalAudio = (await resolveAudio(vocalUrlRaw, vocalKey)) || null;
    const coverKey = typeof meta.cover_r2_key === "string" ? meta.cover_r2_key : null;
    const coverUrl =
      (await resolveAudio(
        row.cover_url || (typeof meta.cover_url === "string" ? meta.cover_url : null),
        coverKey,
      )) || null;
    const beat = beatFromUpload(row, audio, layersAudio, coverUrl, clubAudio, vocalAudio);
    if (beat) beatsFromUploads.push(beat);
  }

  let beatsFromTable: Beat[] = [];
  try {
    // Main published-beats fetch: core columns only. Optional preview clip columns
    // (preview_start_sec / preview_mode) are enriched separately so a lagging
    // PASTE_PREVIEW_CLIP_WINDOW.sql never empties the catalog.
    const beatSelectCore =
      "id,title,slug,genre,mood,bpm,key,created_at,price_basic,price_premium,price_exclusive,cover_url,preview_url,is_published,sort_order,is_hidden,hidden_at,deleted_at";
    const beatSelectMinimal =
      "id,title,slug,genre,mood,bpm,key,created_at,price_basic,price_premium,price_exclusive,cover_url,preview_url";

    const beatsResult = await withOptionalVisibility<BeatRow & VisibilityRow>({
      withVisibility: () =>
        applyPublicVisibilityFilterNoStatus(
          client
            .from("beats")
            .select(beatSelectCore)
            .eq("is_published", true)
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: false })
            .limit(100),
        ),
      withoutVisibility: async () => {
        const publishedCore = await client
          .from("beats")
          .select(
            "id,title,slug,genre,mood,bpm,key,created_at,price_basic,price_premium,price_exclusive,cover_url,preview_url,is_published,sort_order",
          )
          .eq("is_published", true)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: false })
          .limit(100);
        if (!publishedCore.error) return publishedCore;
        console.error("[storefront:beats]", publishedCore.error.message);
        return client
          .from("beats")
          .select(beatSelectMinimal)
          .order("created_at", { ascending: false })
          .limit(100);
      },
    });

    if (beatsResult.error) {
      console.error("[storefront:beats]", beatsResult.error);
      throw new Error(beatsResult.error);
    }

    let rows: BeatRow[] = filterPubliclyVisible(beatsResult.data) as BeatRow[];

    // Optional clip enrichment — tolerate missing columns/table lag.
    if (rows.length > 0) {
      const ids = rows.map((row) => row.id).filter(Boolean);
      const clipSelect = await client
        .from("beats")
        .select("id,preview_start_sec,preview_mode")
        .in("id", ids);
      if (clipSelect.error) {
        console.error("[storefront:beats:clip]", clipSelect.error.message);
        if (!isSchemaLagError(clipSelect.error.message)) {
          console.error(
            "[storefront:beats:clip] unexpected error — continuing without clip columns",
          );
        }
      } else {
        const byId = new Map(
          (clipSelect.data ?? []).map((row) => [
            String((row as { id: string }).id),
            row as Pick<BeatRow, "id" | "preview_start_sec" | "preview_mode">,
          ]),
        );
        rows = rows.map((row) => {
          const clip = byId.get(String(row.id));
          if (!clip) return row;
          return {
            ...row,
            preview_start_sec: clip.preview_start_sec,
            preview_mode: clip.preview_mode,
          };
        });
      }
    }

    const mappedBeats: Beat[] = [];
    for (const row of rows) {
      const mapped = mapBeatRow(row);
      const audio = await resolveAudio(row.preview_url, null);
      if (!audio || audio.startsWith("/audio/")) continue;
      const coverUrl = (await resolveAudio(row.cover_url, null)) || mapped.coverUrl || null;
      mappedBeats.push({
        ...mapped,
        audio,
        coverUrl,
      });
    }
    beatsFromTable = mappedBeats;
  } catch (err) {
    console.error("[storefront:beats]", err instanceof Error ? err.message : err);
  }

  // Prefer upload-sourced beats (real R2 keys); fill gaps from beats table by title slug.
  const byId = new Map<string, Beat>();
  for (const beat of beatsFromTable) byId.set(beat.id, beat);
  for (const beat of beatsFromUploads) byId.set(beat.id, beat);

  const beats = [...byId.values()].sort((a, b) => {
    const order = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    if (order !== 0) return order;
    return b.publishedAt.localeCompare(a.publishedAt);
  });

  const packs: StorefrontPack[] = [];
  for (const row of packUploads) {
    const meta = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
    const previewKey = typeof meta.preview_r2_key === "string" ? meta.preview_r2_key : null;
    const layersKey =
      (typeof meta.layers_preview_r2_key === "string" && meta.layers_preview_r2_key) ||
      (typeof meta.isolated_preview_r2_key === "string" && meta.isolated_preview_r2_key) ||
      null;
    const layersUrlRaw =
      (typeof meta.layers_preview_url === "string" && meta.layers_preview_url) ||
      (typeof meta.isolated_preview_url === "string" && meta.isolated_preview_url) ||
      null;
    const layersPreviewUrl = (await resolveAudio(layersUrlRaw, layersKey)) || null;
    const previewModeEnabled =
      (meta.preview_mode_enabled === true || meta.preview_mode === true || Boolean(layersPreviewUrl)) &&
      Boolean(layersPreviewUrl);
    const clip = normalizePreviewClipMeta(meta);
    const price = optionalMetaPrice(meta, "price") ?? optionalMetaPrice(meta, "price_basic");
    const isFreebie =
      (meta.is_freebie === true || meta.freebie === true) && (price == null || price <= 0);
    const coverKey = typeof meta.cover_r2_key === "string" ? meta.cover_r2_key : null;
    const coverUrl = (await resolveAudio(row.cover_url, coverKey)) || null;
    packs.push({
      id: row.id,
      title: row.title,
      coverUrl,
      previewUrl: (await resolveAudio(row.preview_url, previewKey)) || null,
      layersPreviewUrl,
      previewModeEnabled,
      previewStartSec: clip.preview_start_sec,
      previewWindowMode: clip.preview_mode,
      durationSec: clip.duration_sec,
      // Masters never ship on the public catalog — fulfill via post-payment / freebie unlock only.
      fileUrl: null,
      createdAt: row.created_at,
      sortOrder: typeof row.sort_order === "number" ? row.sort_order : 0,
      price,
      salePrice: optionalMetaPrice(meta, "sale_price"),
      bpm: Number.isFinite(metaNumber(meta, "bpm", NaN)) ? metaNumber(meta, "bpm", NaN) : null,
      key: metaString(meta, "key", "") || null,
      genre: metaString(meta, "genre", "") || null,
      isFreebie,
      kind: row.kind === "vault" ? "vault" : "pack",
    });
  }

  const photos: StorefrontPhoto[] = [];
  for (const row of photoUploads) {
    const meta = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
    const coverKey =
      (typeof meta.cover_r2_key === "string" ? meta.cover_r2_key : null) ||
      row.r2_key ||
      null;
    const imageUrl =
      publicUrlForKey(coverKey || "") || (await resolveAudio(row.cover_url, coverKey));
    if (!imageUrl) continue;
    photos.push({
      id: row.id,
      title: row.title,
      imageUrl,
      createdAt: row.created_at,
      sortOrder: typeof row.sort_order === "number" ? row.sort_order : 0,
      price: optionalMetaPrice(meta, "price") ?? optionalMetaPrice(meta, "price_basic"),
      salePrice: optionalMetaPrice(meta, "sale_price"),
    });
  }

  return { beats, packs, photos };
}
