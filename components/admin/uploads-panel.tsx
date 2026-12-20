"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { isOwnerAccount } from "@/lib/auth/permissions";
import { formatHttpError, uploadFileDirectToR2 } from "@/lib/admin-upload-client";
import type { R2Folder } from "@/lib/r2";
import { useAuth } from "@/components/auth-provider";
import { OwnerMediaPreviews } from "@/components/owner-media-previews";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";

type UploadKind = "beat" | "pack" | "vault" | "photo";

function primaryFolder(kind: UploadKind): R2Folder {
  if (kind === "beat") return "beats";
  if (kind === "pack") return "packs";
  if (kind === "vault") return "vault";
  return "covers";
}

type UploadRow = {
  id: string;
  kind: UploadKind;
  title: string;
  status: string;
  created_at: string;
  cover_url?: string | null;
  preview_url?: string | null;
};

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
  const [releaseType, setReleaseType] = useState("beat_tape");
  const [minTier, setMinTier] = useState("free");
  const [file, setFile] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [preview, setPreview] = useState<File | null>(null);
  const [uploads, setUploads] = useState<UploadRow[]>([]);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [progressLabel, setProgressLabel] = useState("");
  const [progressPct, setProgressPct] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/uploads");
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        uploads?: UploadRow[];
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(formatHttpError(response, data, "Could not load uploads."));
        return;
      }
      setUploads(data.uploads ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Uploads API unreachable.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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
      metadata.price_premium = 99.99;
      metadata.price_exclusive = 499;
    }
    if (kind === "vault") {
      metadata.release_type = releaseType;
      metadata.min_tier = minTier;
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
        const uploaded = await uploadFileDirectToR2(file, primaryFolder(kind), {
          signal: controller.signal,
          onProgress: track("Primary"),
        });
        fileKey = uploaded.key;
        fileUrl = uploaded.url;
        if (kind === "photo") {
          coverKey = uploaded.key;
          coverUrl = uploaded.url;
        }
      }
      if (preview) {
        const uploaded = await uploadFileDirectToR2(preview, primaryFolder(kind), {
          signal: controller.signal,
          onProgress: track("Preview"),
        });
        previewKey = uploaded.key;
        previewUrl = uploaded.url;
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
              <Field label="Basic price" htmlFor="price">
                <input id="price" className={inputClass} value={priceBasic} onChange={(e) => setPriceBasic(e.target.value)} />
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
            <Field label="Preview audio (optional)" htmlFor="preview">
              <input
                id="preview"
                type="file"
                accept="audio/*"
                onChange={(e) => setPreview(e.target.files?.[0] ?? null)}
                className="block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
              />
            </Field>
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

      <aside className="h-fit rounded-2xl border border-line bg-panel p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold text-foreground">Recent</h3>
          <button type="button" className={ghostButton + " h-8 px-3 text-xs"} onClick={() => void load()}>
            Refresh
          </button>
        </div>
        <ul className="mt-3 space-y-2 text-sm">
          {uploads.length === 0 ? (
            <li className="text-muted">No uploads yet.</li>
          ) : (
            uploads.map((item) => (
              <li key={item.id} className="rounded-xl border border-line bg-canvas px-3 py-2">
                <p className="font-semibold text-foreground">{item.title}</p>
                <p className="text-xs text-muted">
                  {item.kind} · {item.status}
                </p>
              </li>
            ))
          )}
        </ul>
      </aside>
    </div>
    </div>
  );
}
