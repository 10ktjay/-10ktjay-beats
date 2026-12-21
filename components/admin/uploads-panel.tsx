"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { isOwnerAccount } from "@/lib/auth/permissions";
import { formatHttpError, uploadFileDirectToR2 } from "@/lib/admin-upload-client";
import type { R2Folder } from "@/lib/r2";
import { useAuth } from "@/components/auth-provider";
import { OwnerMediaPreviews } from "@/components/owner-media-previews";
import {
  PreviewClipControls,
  previewClipFromMeta,
  type PreviewClipValue,
} from "@/components/preview-clip-controls";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";

type UploadKind = "beat" | "pack" | "vault" | "photo";

function primaryFolder(kind: UploadKind, opts?: { primaryIsPreview?: boolean }): R2Folder {
  // When no separate Full Mix preview is attached, streamable beat primaries go under
  // `previews/` so storefront can use `/api/media/...` (masters stay in `beats/`).
  if (kind === "beat" && opts?.primaryIsPreview) return "previews";
  if (kind === "beat") return "beats";
  if (kind === "pack") return "packs";
  if (kind === "vault") return "vault";
  return "covers";
}

function isLikelyAudioFile(file: File) {
  const name = file.name.toLowerCase();
  if (/\.(mp3|wav|m4a|aac|ogg)$/.test(name)) return true;
  return (file.type || "").toLowerCase().startsWith("audio/");
}

type UploadRow = {
  id: string;
  kind: UploadKind;
  title: string;
  status: string;
  created_at: string;
  sort_order?: number;
  metadata?: Record<string, unknown> | null;
  cover_url?: string | null;
  preview_url?: string | null;
  r2_key?: string | null;
  is_hidden?: boolean | null;
  hidden_at?: string | null;
  deleted_at?: string | null;
};

type ListFilter = "all" | "hidden";

export function UploadsPanel({ hideMediaPreviews = false }: { hideMediaPreviews?: boolean }) {
  const { user } = useAuth();
  const owner = isOwnerAccount({ email: user?.email, role: user?.role });
  const [kind, setKind] = useState<UploadKind>("beat");
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<"draft" | "published">("draft");
  const [bpm, setBpm] = useState("140");
  const [key, setKey] = useState("Am");
  const [genre, setGenre] = useState("Trap");
  const [priceBasic, setPriceBasic] = useState("29.99");
  const [pricePremium, setPricePremium] = useState("99.99");
  const [priceExclusive, setPriceExclusive] = useState("499");
  const [itemPrice, setItemPrice] = useState("");
  const [salePrice, setSalePrice] = useState("");
  const [releaseType, setReleaseType] = useState("beat_tape");
  const [minTier, setMinTier] = useState("free");
  const [file, setFile] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [preview, setPreview] = useState<File | null>(null);
  const [layersPreview, setLayersPreview] = useState<File | null>(null);
  const [previewModeEnabled, setPreviewModeEnabled] = useState(false);
  const [previewClip, setPreviewClip] = useState<PreviewClipValue>({
    mode: "first45",
    startSec: 0,
    durationSec: null,
  });
  const [isFreebie, setIsFreebie] = useState(false);
  const [uploads, setUploads] = useState<UploadRow[]>([]);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [progressLabel, setProgressLabel] = useState("");
  const [progressPct, setProgressPct] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const [editing, setEditing] = useState<UploadRow | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editKind, setEditKind] = useState<UploadKind>("beat");
  const [editStatus, setEditStatus] = useState<"draft" | "published">("draft");
  const [editBpm, setEditBpm] = useState("140");
  const [editKey, setEditKey] = useState("Am");
  const [editGenre, setEditGenre] = useState("Trap");
  const [editPriceBasic, setEditPriceBasic] = useState("29.99");
  const [editPricePremium, setEditPricePremium] = useState("99.99");
  const [editPriceExclusive, setEditPriceExclusive] = useState("499");
  const [editItemPrice, setEditItemPrice] = useState("");
  const [editSalePrice, setEditSalePrice] = useState("");
  const [editPreviewModeEnabled, setEditPreviewModeEnabled] = useState(false);
  const [editPreviewClip, setEditPreviewClip] = useState<PreviewClipValue>({
    mode: "first45",
    startSec: 0,
    durationSec: null,
  });
  const [editIsFreebie, setEditIsFreebie] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [listFilter, setListFilter] = useState<ListFilter>("all");

  const load = useCallback(async () => {
    try {
      const qs = listFilter === "hidden" ? "?hidden=1" : "";
      const response = await fetch(`/api/admin/uploads${qs}`);
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        uploads?: UploadRow[];
        error?: string;
        warning?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(formatHttpError(response, data, "Could not load uploads."));
        return;
      }
      setUploads(data.uploads ?? []);
      if (data.warning) setNote(data.warning);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Uploads API unreachable.");
    }
  }, [listFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const uploadPreviewAudioUrl = useMemo(() => {
    const source = preview ?? (file && file.type.startsWith("audio/") ? file : null);
    if (!source) return null;
    return URL.createObjectURL(source);
  }, [preview, file]);

  useEffect(() => {
    return () => {
      if (uploadPreviewAudioUrl) URL.revokeObjectURL(uploadPreviewAudioUrl);
    };
  }, [uploadPreviewAudioUrl]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNote("");
    if (title.trim().length < 2) return setError("Add a title.");
    if (!file && kind !== "photo") return setError("Choose a primary file.");
    if (kind === "photo" && !cover && !file) return setError("Choose a photo file.");

    const metadata: Record<string, unknown> = {};
    if (kind === "beat") {
      metadata.bpm = Number(bpm) || 140;
      metadata.key = key;
      metadata.genre = genre;
      metadata.price_basic = Number(priceBasic) || 29.99;
      metadata.price_premium = Number(pricePremium) || 99.99;
      metadata.price_exclusive = Number(priceExclusive) || 499;
      if (salePrice.trim()) metadata.sale_price = Number(salePrice) || 0;
    }
    if (kind === "pack" || kind === "photo") {
      if (itemPrice.trim()) metadata.price = Number(itemPrice) || 0;
      if (salePrice.trim()) metadata.sale_price = Number(salePrice) || 0;
    }
    if (kind === "vault") {
      metadata.release_type = releaseType;
      metadata.min_tier = minTier;
      if (itemPrice.trim()) metadata.price = Number(itemPrice) || 0;
      if (salePrice.trim()) metadata.sale_price = Number(salePrice) || 0;
    }
    if (kind === "pack" || kind === "vault") {
      if (bpm.trim()) metadata.bpm = Number(bpm) || 0;
      if (key.trim()) metadata.key = key;
      if (genre.trim()) metadata.genre = genre;
      metadata.is_freebie = isFreebie;
      metadata.preview_mode_enabled = previewModeEnabled;
    }
    if (kind === "beat") {
      metadata.preview_mode_enabled = previewModeEnabled;
    }
    if (kind === "beat" || kind === "pack" || kind === "vault") {
      metadata.preview_mode = previewClip.mode;
      metadata.preview_start_sec = previewClip.startSec;
      if (previewClip.durationSec != null) metadata.duration_sec = previewClip.durationSec;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPending(true);
    setProgressPct(0);
    setProgressLabel("Starting upload…");
    try {
      let fileKey: string | undefined;
      let fileUrl: string | undefined;
      let previewKey: string | undefined;
      let previewUrl: string | undefined;
      let layersPreviewKey: string | undefined;
      let layersPreviewUrl: string | undefined;
      let coverKey: string | undefined;
      let coverUrl: string | undefined;

      const track = (label: string) => (p: { percent: number; mode: string; partNumber?: number; partCount?: number }) => {
        setProgressPct(p.percent);
        const part =
          p.mode === "multipart" && p.partNumber && p.partCount
            ? ` · part ${p.partNumber}/${p.partCount}`
            : "";
        setProgressLabel(`${label} ${p.percent}% (${p.mode})${part}`);
      };

      if (file) {
        const primaryIsPreview = kind === "beat" && !preview && isLikelyAudioFile(file);
        const uploaded = await uploadFileDirectToR2(file, primaryFolder(kind, { primaryIsPreview }), {
          signal: controller.signal,
          onProgress: track("Primary"),
        });
        fileKey = uploaded.key;
        fileUrl = uploaded.url;
        if (primaryIsPreview) {
          previewKey = uploaded.key;
          previewUrl = uploaded.url;
        }
        if (kind === "photo") {
          coverKey = uploaded.key;
          coverUrl = uploaded.url;
        }
      }
      if (preview) {
        const uploaded = await uploadFileDirectToR2(preview, "previews", {
          signal: controller.signal,
          onProgress: track("Preview"),
        });
        previewKey = uploaded.key;
        previewUrl = uploaded.url;
      }
      if (layersPreview) {
        const uploaded = await uploadFileDirectToR2(layersPreview, "previews", {
          signal: controller.signal,
          onProgress: track("Layers"),
        });
        layersPreviewKey = uploaded.key;
        layersPreviewUrl = uploaded.url;
        metadata.layers_preview_r2_key = uploaded.key;
        metadata.layers_preview_url = uploaded.url;
        metadata.preview_mode_enabled = true;
      }
      if (cover) {
        const uploaded = await uploadFileDirectToR2(cover, "covers", {
          signal: controller.signal,
          onProgress: track("Cover"),
        });
        coverKey = uploaded.key;
        coverUrl = uploaded.url;
      }

      setProgressLabel("Saving metadata…");
      const response = await fetch("/api/admin/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          title: title.trim(),
          status,
          metadata,
          fileKey,
          fileUrl,
          previewKey,
          previewUrl,
          layersPreviewKey,
          layersPreviewUrl,
          coverKey,
          coverUrl,
        }),
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        warning?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(`[save] ${formatHttpError(response, data, "Upload failed.")}`);
        return;
      }
      setNote(data.warning ? `Upload saved — ${data.warning}` : "Upload saved.");
      setTitle("");
      setFile(null);
      setCover(null);
      setPreview(null);
      setLayersPreview(null);
      setPreviewModeEnabled(false);
      setPreviewClip({ mode: "first45", startSec: 0, durationSec: null });
      setIsFreebie(false);
      setProgressPct(100);
      setProgressLabel("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload request failed.");
    } finally {
      setPending(false);
      abortRef.current = null;
    }
  }

  function onCancelUpload() {
    abortRef.current?.abort();
    setPending(false);
    setProgressLabel("");
    setProgressPct(0);
    setError("Upload cancelled. Multipart sessions were aborted when possible.");
  }

  function openEdit(item: UploadRow) {
    const meta = (item.metadata && typeof item.metadata === "object" ? item.metadata : {}) as Record<string, unknown>;
    setEditing(item);
    setEditTitle(item.title);
    setEditKind(item.kind);
    setEditStatus(item.status === "published" ? "published" : "draft");
    setEditBpm(String(meta.bpm ?? "140"));
    setEditKey(String(meta.key ?? "Am"));
    setEditGenre(String(meta.genre ?? "Trap"));
    setEditPriceBasic(String(meta.price_basic ?? "29.99"));
    setEditPricePremium(String(meta.price_premium ?? "99.99"));
    setEditPriceExclusive(String(meta.price_exclusive ?? "499"));
    setEditItemPrice(String(meta.price ?? meta.price_basic ?? ""));
    setEditSalePrice(meta.sale_price != null && meta.sale_price !== "" ? String(meta.sale_price) : "");
    setEditPreviewModeEnabled(meta.preview_mode_enabled === true || meta.preview_mode === true);
    setEditPreviewClip(previewClipFromMeta(meta));
    setEditIsFreebie(meta.is_freebie === true || meta.freebie === true);
  }

  async function saveEdit() {
    if (!editing) return;
    setEditSaving(true);
    setError("");
    try {
      const metadata: Record<string, unknown> = {
        ...(editing.metadata && typeof editing.metadata === "object" ? editing.metadata : {}),
      };
      if (editKind === "beat") {
        metadata.bpm = Number(editBpm) || 140;
        metadata.key = editKey;
        metadata.genre = editGenre;
        metadata.price_basic = Number(editPriceBasic) || 29.99;
        metadata.price_premium = Number(editPricePremium) || 99.99;
        metadata.price_exclusive = Number(editPriceExclusive) || 499;
        if (editSalePrice.trim()) metadata.sale_price = Number(editSalePrice) || 0;
        else delete metadata.sale_price;
        metadata.preview_mode_enabled = editPreviewModeEnabled;
        metadata.preview_mode = editPreviewClip.mode;
        metadata.preview_start_sec = editPreviewClip.startSec;
        if (editPreviewClip.durationSec != null) metadata.duration_sec = editPreviewClip.durationSec;
        else delete metadata.duration_sec;
      } else {
        if (editItemPrice.trim()) metadata.price = Number(editItemPrice) || 0;
        else delete metadata.price;
        if (editSalePrice.trim()) metadata.sale_price = Number(editSalePrice) || 0;
        else delete metadata.sale_price;
        if (editKind === "pack" || editKind === "vault") {
          metadata.bpm = Number(editBpm) || 0;
          metadata.key = editKey;
          metadata.genre = editGenre;
          metadata.is_freebie = editIsFreebie;
          metadata.preview_mode_enabled = editPreviewModeEnabled;
          metadata.preview_mode = editPreviewClip.mode;
          metadata.preview_start_sec = editPreviewClip.startSec;
          if (editPreviewClip.durationSec != null) metadata.duration_sec = editPreviewClip.durationSec;
          else delete metadata.duration_sec;
        }
      }
      const response = await fetch(`/api/admin/uploads/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle.trim(),
          kind: editKind,
          status: editStatus,
          metadata,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        warning?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(formatHttpError(response, data, "Could not update upload."));
        return;
      }
      setNote(data.warning ? `Upload updated — ${data.warning}` : "Upload updated.");
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setEditSaving(false);
    }
  }

  async function moveUpload(id: string, direction: "up" | "down") {
    setError("");
    const response = await fetch(`/api/admin/uploads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ move: direction }),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(formatHttpError(response, data, "Could not reorder."));
      return;
    }
    await load();
  }

  async function setUploadVisibility(item: UploadRow, visibility: "hide" | "show") {
    setError("");
    const response = await fetch(`/api/admin/uploads/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visibility }),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(formatHttpError(response, data, visibility === "hide" ? "Could not hide." : "Could not restore."));
      return;
    }
    setNote(
      visibility === "hide"
        ? "Hidden from all public surfaces (R2 kept). Use Hidden filter to restore."
        : "Restored to public catalog.",
    );
    await load();
  }

  async function deleteUpload(item: UploadRow) {
    if (
      !window.confirm(
        `Delete “${item.title}”? This soft-deletes the record, blocks reads/downloads, and removes R2 object(s). This cannot be undone from Hide.`,
      )
    ) {
      return;
    }
    setError("");
    const response = await fetch(`/api/admin/uploads/${item.id}`, { method: "DELETE" });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(formatHttpError(response, data, "Could not delete upload."));
      return;
    }
    setNote("Upload deleted (soft-delete + R2 revoked when present).");
    if (editing?.id === item.id) setEditing(null);
    await load();
  }

  return (
    <div className="space-y-8">
      {owner && !hideMediaPreviews ? <OwnerMediaPreviews /> : null}
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        <h2 className="font-display text-2xl font-semibold text-foreground">Upload Center</h2>
        <p className="mt-1 text-sm text-secondary">
          Beats, packs, vault releases, and cover art — direct to R2 (multipart auto for files ≥ 100 MB).
        </p>

        <form onSubmit={onSubmit} className="mt-5 space-y-4 rounded-2xl border border-line bg-panel p-4">
          <div className="flex flex-wrap gap-2">
            {(["beat", "pack", "vault", "photo"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setKind(item)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${
                  kind === item ? "border-gold bg-gold text-white" : "border-line text-secondary"
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          <Field label="Title" htmlFor="upload-title">
            <input id="upload-title" className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>

          {kind === "beat" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="BPM" htmlFor="bpm">
                <input id="bpm" className={inputClass} value={bpm} onChange={(e) => setBpm(e.target.value)} />
              </Field>
              <Field label="Key" htmlFor="key">
                <input id="key" className={inputClass} value={key} onChange={(e) => setKey(e.target.value)} />
              </Field>
              <Field label="Genre" htmlFor="genre">
                <input id="genre" className={inputClass} value={genre} onChange={(e) => setGenre(e.target.value)} />
              </Field>
              <Field label="Basic price" htmlFor="price-basic">
                <input
                  id="price-basic"
                  className={inputClass}
                  type="number"
                  step="0.01"
                  value={priceBasic}
                  onChange={(e) => setPriceBasic(e.target.value)}
                />
              </Field>
              <Field label="Premium price" htmlFor="price-premium">
                <input
                  id="price-premium"
                  className={inputClass}
                  type="number"
                  step="0.01"
                  value={pricePremium}
                  onChange={(e) => setPricePremium(e.target.value)}
                />
              </Field>
              <Field label="Exclusive price" htmlFor="price-exclusive">
                <input
                  id="price-exclusive"
                  className={inputClass}
                  type="number"
                  step="0.01"
                  value={priceExclusive}
                  onChange={(e) => setPriceExclusive(e.target.value)}
                />
              </Field>
              <Field label="Sale price override (optional)" htmlFor="sale-price">
                <input
                  id="sale-price"
                  className={inputClass}
                  type="number"
                  step="0.01"
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                  placeholder="When on master sale"
                />
              </Field>
            </div>
          ) : null}

          {kind === "pack" || kind === "photo" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Price" htmlFor="item-price">
                <input
                  id="item-price"
                  className={inputClass}
                  type="number"
                  step="0.01"
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  placeholder="0.00"
                />
              </Field>
              <Field label="Sale price override (optional)" htmlFor="item-sale">
                <input
                  id="item-sale"
                  className={inputClass}
                  type="number"
                  step="0.01"
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                />
              </Field>
            </div>
          ) : null}

          {kind === "vault" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Release type" htmlFor="rtype">
                <select id="rtype" className={inputClass} value={releaseType} onChange={(e) => setReleaseType(e.target.value)}>
                  <option value="beat_tape">Beat tape</option>
                  <option value="dj_mix">DJ mix</option>
                  <option value="mixtape">Mixtape</option>
                  <option value="album">Album</option>
                </select>
              </Field>
              <Field label="Min tier" htmlFor="tier">
                <select id="tier" className={inputClass} value={minTier} onChange={(e) => setMinTier(e.target.value)}>
                  <option value="free">Free</option>
                  <option value="insider">Insider</option>
                  <option value="vip">VIP</option>
                </select>
              </Field>
              <Field label="Price (optional)" htmlFor="vault-price">
                <input
                  id="vault-price"
                  className={inputClass}
                  type="number"
                  step="0.01"
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                />
              </Field>
              <Field label="Sale price override (optional)" htmlFor="vault-sale">
                <input
                  id="vault-sale"
                  className={inputClass}
                  type="number"
                  step="0.01"
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                />
              </Field>
            </div>
          ) : null}

          <Field label={kind === "photo" ? "Photo file" : "Primary file (audio / zip)"} htmlFor="file">
            <input
              id="file"
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
            />
          </Field>

          {kind === "pack" || kind === "vault" ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="BPM" htmlFor="pack-bpm">
                <input id="pack-bpm" className={inputClass} value={bpm} onChange={(e) => setBpm(e.target.value)} />
              </Field>
              <Field label="Key" htmlFor="pack-key">
                <input id="pack-key" className={inputClass} value={key} onChange={(e) => setKey(e.target.value)} />
              </Field>
              <Field label="Genre" htmlFor="pack-genre">
                <input id="pack-genre" className={inputClass} value={genre} onChange={(e) => setGenre(e.target.value)} />
              </Field>
            </div>
          ) : null}

          {kind === "beat" || kind === "pack" || kind === "vault" ? (
            <>
              <Field
                label={kind === "beat" ? "Full Mix preview (optional if primary is preview)" : "Full Mix preview audio"}
                htmlFor="preview"
              >
                <input
                  id="preview"
                  type="file"
                  accept="audio/*"
                  onChange={(e) => setPreview(e.target.files?.[0] ?? null)}
                  className="block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
                />
              </Field>
              <Field label="Isolated Layers preview (optional)" htmlFor="layers-preview">
                <input
                  id="layers-preview"
                  type="file"
                  accept="audio/*"
                  onChange={(e) => setLayersPreview(e.target.files?.[0] ?? null)}
                  className="block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
                />
              </Field>
              <label className="flex items-center gap-2 text-sm text-secondary">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-gold"
                  checked={previewModeEnabled || Boolean(layersPreview)}
                  onChange={(e) => setPreviewModeEnabled(e.target.checked)}
                />
                Enable Preview Mode toggle (Full Mix / Isolated Layers)
              </label>
              <PreviewClipControls
                value={previewClip}
                onChange={setPreviewClip}
                audioUrl={uploadPreviewAudioUrl}
                disabled={pending}
              />
            </>
          ) : null}

          {kind === "pack" || kind === "vault" ? (
            <label className="flex items-center gap-2 text-sm text-secondary">
              <input
                type="checkbox"
                className="h-4 w-4 accent-gold"
                checked={isFreebie}
                onChange={(e) => setIsFreebie(e.target.checked)}
              />
              Freebie lead magnet ($0 + name/email unlock)
            </label>
          ) : null}

          <Field label="Cover art (optional)" htmlFor="cover">
            <input
              id="cover"
              type="file"
              accept="image/*"
              onChange={(e) => setCover(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
            />
          </Field>

          <fieldset className="flex gap-3">
            <label className="flex items-center gap-2 text-sm text-secondary">
              <input type="radio" checked={status === "draft"} onChange={() => setStatus("draft")} className="accent-gold" />
              Draft
            </label>
            <label className="flex items-center gap-2 text-sm text-secondary">
              <input type="radio" checked={status === "published"} onChange={() => setStatus("published")} className="accent-gold" />
              Publish
            </label>
          </fieldset>

          {pending && progressLabel ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs text-secondary">
                <span>{progressLabel}</span>
                <span className="font-semibold text-foreground">{progressPct}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-canvas">
                <div
                  className="h-full rounded-full bg-gold transition-[width] duration-200"
                  style={{ width: `${Math.max(2, progressPct)}%` }}
                />
              </div>
            </div>
          ) : null}
          {error ? <Banner tone="error">{error}</Banner> : null}
          {note ? <Banner tone="ok">{note}</Banner> : null}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={pending}>
              {pending ? "Uploading…" : "Upload"}
            </button>
            {pending ? (
              <button type="button" className={ghostButton} onClick={onCancelUpload}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      </div>

      <aside className="h-fit rounded-2xl border border-line bg-panel p-4 lg:sticky lg:top-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold text-foreground">Recent</h3>
          <button type="button" className={ghostButton + " h-8 px-3 text-xs"} onClick={() => void load()}>
            Refresh
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(["all", "hidden"] as const).map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setListFilter(filter)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold capitalize ${
                listFilter === filter ? "border-gold bg-gold text-white" : "border-line text-secondary"
              }`}
            >
              {filter === "all" ? "All" : "Hidden"}
            </button>
          ))}
        </div>
        <ul className="mt-3 max-h-[70vh] space-y-2 overflow-y-auto text-sm">
          {uploads.length === 0 ? (
            <li className="text-muted">
              {listFilter === "hidden" ? "No hidden uploads." : "No uploads yet."}
            </li>
          ) : (
            uploads.map((item) => {
              const hidden = item.is_hidden === true || Boolean(item.hidden_at);
              return (
              <li key={item.id} className="rounded-xl border border-line bg-canvas px-3 py-2">
                <p className="font-semibold text-foreground">{item.title}</p>
                <p className="text-xs text-muted">
                  {item.kind} · {item.status}
                  {hidden ? " · hidden" : ""}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button type="button" className={ghostButton + " h-7 px-2 text-[11px]"} onClick={() => openEdit(item)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className={ghostButton + " h-7 px-2 text-[11px]"}
                    onClick={() => void moveUpload(item.id, "up")}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={ghostButton + " h-7 px-2 text-[11px]"}
                    onClick={() => void moveUpload(item.id, "down")}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={ghostButton + " h-7 px-2 text-[11px]"}
                    onClick={() => void setUploadVisibility(item, hidden ? "show" : "hide")}
                  >
                    {hidden ? "Restore" : "Hide"}
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-7 items-center rounded-full border border-[#E11D2E]/45 px-2 text-[11px] font-semibold text-[#E11D2E] hover:bg-[#E11D2E]/10"
                    onClick={() => void deleteUpload(item)}
                  >
                    Delete
                  </button>
                </div>
              </li>
              );
            })
          )}
        </ul>
      </aside>
    </div>

    {editing ? (
      <div className="fixed inset-0 z-[80] flex items-end justify-center p-4 sm:items-center">
        <button type="button" className="absolute inset-0 bg-black/70 backdrop-blur-sm" aria-label="Close" onClick={() => setEditing(null)} />
        <div className="relative z-10 w-full max-w-lg space-y-3 rounded-2xl border border-white/12 bg-[#0D0D0D] p-4 shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
          <h3 className="font-display text-lg font-semibold text-foreground">Edit upload</h3>
          <Field label="Title" htmlFor="edit-title">
            <input id="edit-title" className={inputClass} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Kind" htmlFor="edit-kind">
              <select
                id="edit-kind"
                className={inputClass}
                value={editKind}
                onChange={(e) => setEditKind(e.target.value as UploadKind)}
              >
                <option value="beat">beat</option>
                <option value="pack">pack</option>
                <option value="vault">vault</option>
                <option value="photo">photo</option>
              </select>
            </Field>
            <Field label="Status" htmlFor="edit-status">
              <select
                id="edit-status"
                className={inputClass}
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as "draft" | "published")}
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </select>
            </Field>
          </div>
          {editKind === "beat" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="BPM" htmlFor="edit-bpm">
                <input id="edit-bpm" className={inputClass} value={editBpm} onChange={(e) => setEditBpm(e.target.value)} />
              </Field>
              <Field label="Key" htmlFor="edit-key">
                <input id="edit-key" className={inputClass} value={editKey} onChange={(e) => setEditKey(e.target.value)} />
              </Field>
              <Field label="Genre" htmlFor="edit-genre">
                <input id="edit-genre" className={inputClass} value={editGenre} onChange={(e) => setEditGenre(e.target.value)} />
              </Field>
              <Field label="Basic price" htmlFor="edit-price-basic">
                <input
                  id="edit-price-basic"
                  className={inputClass}
                  type="number"
                  step="0.01"
                  value={editPriceBasic}
                  onChange={(e) => setEditPriceBasic(e.target.value)}
                />
              </Field>
              <Field label="Premium price" htmlFor="edit-price-premium">
                <input
                  id="edit-price-premium"
                  className={inputClass}
                  type="number"
                  step="0.01"
                  value={editPricePremium}
                  onChange={(e) => setEditPricePremium(e.target.value)}
                />
              </Field>
              <Field label="Exclusive price" htmlFor="edit-price-exclusive">
                <input
                  id="edit-price-exclusive"
                  className={inputClass}
                  type="number"
                  step="0.01"
                  value={editPriceExclusive}
                  onChange={(e) => setEditPriceExclusive(e.target.value)}
                />
              </Field>
              <Field label="Sale price override" htmlFor="edit-sale-price">
                <input
                  id="edit-sale-price"
                  className={inputClass}
                  type="number"
                  step="0.01"
                  value={editSalePrice}
                  onChange={(e) => setEditSalePrice(e.target.value)}
                  placeholder="Optional"
                />
              </Field>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {editKind === "pack" || editKind === "vault" ? (
                <>
                  <Field label="BPM" htmlFor="edit-pack-bpm">
                    <input id="edit-pack-bpm" className={inputClass} value={editBpm} onChange={(e) => setEditBpm(e.target.value)} />
                  </Field>
                  <Field label="Key" htmlFor="edit-pack-key">
                    <input id="edit-pack-key" className={inputClass} value={editKey} onChange={(e) => setEditKey(e.target.value)} />
                  </Field>
                  <Field label="Genre" htmlFor="edit-pack-genre">
                    <input id="edit-pack-genre" className={inputClass} value={editGenre} onChange={(e) => setEditGenre(e.target.value)} />
                  </Field>
                </>
              ) : null}
              <Field label="Price" htmlFor="edit-item-price">
                <input
                  id="edit-item-price"
                  className={inputClass}
                  type="number"
                  step="0.01"
                  value={editItemPrice}
                  onChange={(e) => setEditItemPrice(e.target.value)}
                />
              </Field>
              <Field label="Sale price override" htmlFor="edit-item-sale">
                <input
                  id="edit-item-sale"
                  className={inputClass}
                  type="number"
                  step="0.01"
                  value={editSalePrice}
                  onChange={(e) => setEditSalePrice(e.target.value)}
                />
              </Field>
            </div>
          )}
          {editKind === "beat" || editKind === "pack" || editKind === "vault" ? (
            <>
              <label className="flex items-center gap-2 text-sm text-secondary">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-gold"
                  checked={editPreviewModeEnabled}
                  onChange={(e) => setEditPreviewModeEnabled(e.target.checked)}
                />
                Preview Mode enabled (Full Mix / Isolated Layers)
              </label>
              <PreviewClipControls
                value={editPreviewClip}
                onChange={setEditPreviewClip}
                audioUrl={editing?.preview_url ?? null}
                disabled={editSaving}
              />
            </>
          ) : null}
          {editKind === "pack" || editKind === "vault" ? (
            <label className="flex items-center gap-2 text-sm text-secondary">
              <input
                type="checkbox"
                className="h-4 w-4 accent-gold"
                checked={editIsFreebie}
                onChange={(e) => setEditIsFreebie(e.target.checked)}
              />
              Freebie lead magnet
            </label>
          ) : null}
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" className={primaryButton} disabled={editSaving} onClick={() => void saveEdit()}>
              {editSaving ? "Saving…" : "Save"}
            </button>
            <button type="button" className={ghostButton} onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    ) : null}
    </div>
  );
}
