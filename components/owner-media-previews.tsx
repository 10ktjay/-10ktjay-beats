"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  defaultAspectForCategory,
  type VideoAspect,
  type VideoPreview,
  type VideoPreviewCategory,
} from "@/lib/video-previews";
import { formatHttpError, uploadFileDirectToR2 } from "@/lib/admin-upload-client";
import { OccSubPanel, OccSubTabBar } from "@/components/occ-sub-tabs";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";

type AbDemo = {
  id: string;
  title: string;
  raw_url: string;
  master_url: string;
  is_active: boolean;
  sort_order?: number;
  created_at: string;
  is_hidden?: boolean | null;
  hidden_at?: string | null;
};

type MediaSub = "ab" | "video" | "library";

export function OwnerMediaPreviews({
  compact,
  sub: controlledSub,
  onSubChange,
}: {
  compact?: boolean;
  sub?: string;
  onSubChange?: (id: string) => void;
}) {
  const [localSub, setLocalSub] = useState<MediaSub>("ab");
  const sub: MediaSub =
    controlledSub === "ab" || controlledSub === "video" || controlledSub === "library"
      ? controlledSub
      : localSub;
  const setSub = (id: string) => {
    if (onSubChange) onSubChange(id);
    else if (id === "ab" || id === "video" || id === "library") setLocalSub(id);
  };
  const [previews, setPreviews] = useState<VideoPreview[]>([]);
  const [demos, setDemos] = useState<AbDemo[]>([]);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const [abTitle, setAbTitle] = useState("A/B Monitor");
  const [rawFile, setRawFile] = useState<File | null>(null);
  const [masterFile, setMasterFile] = useState<File | null>(null);
  const [abPending, setAbPending] = useState(false);
  const [abProgress, setAbProgress] = useState("");
  const abAbortRef = useRef<AbortController | null>(null);

  const [vTitle, setVTitle] = useState("");
  const [category, setCategory] = useState<VideoPreviewCategory>("clip");
  const [aspect, setAspect] = useState<VideoAspect>("9:16");
  const [videoUrl, setVideoUrl] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [featured, setFeatured] = useState(true);
  const [caseFormat, setCaseFormat] = useState("");
  const [caseDeliverables, setCaseDeliverables] = useState("");
  const [caseTurnaround, setCaseTurnaround] = useState("");
  const [caseResult, setCaseResult] = useState("");
  const [ogTitle, setOgTitle] = useState("");
  const [ogDescription, setOgDescription] = useState("");
  const [videoPending, setVideoPending] = useState(false);
  const [videoProgress, setVideoProgress] = useState("");
  const videoAbortRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const [videosRes, demosRes] = await Promise.all([
        fetch("/api/admin/video-previews"),
        fetch("/api/admin/ab-demos"),
      ]);
      const videosData = (await videosRes.json().catch(() => null)) as {
        ok?: boolean;
        previews?: VideoPreview[];
        error?: string;
      } | null;
      const demosData = (await demosRes.json().catch(() => null)) as {
        ok?: boolean;
        demos?: AbDemo[];
        error?: string;
      } | null;

      if (!videosRes.ok || !videosData?.ok) {
        setError(formatHttpError(videosRes, videosData, demosData?.error ?? "Could not load media previews."));
        return;
      }
      setPreviews(videosData.previews ?? []);
      if (demosRes.ok && demosData?.ok) setDemos(demosData.demos ?? []);
      else if (!demosRes.ok) {
        setError(formatHttpError(demosRes, demosData, "Could not load A/B demos."));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Media previews API unreachable.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setAspect(defaultAspectForCategory(category));
  }, [category]);

  async function onUploadAb(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNote("");
    if (!rawFile || !masterFile) {
      setError("Choose both Deck A (Raw) and Deck B (Mastered) audio files.");
      return;
    }
    abAbortRef.current?.abort();
    const controller = new AbortController();
    abAbortRef.current = controller;
    setAbPending(true);
    setAbProgress("Uploading Deck A…");
    try {
      const track =
        (label: string) =>
        (p: { percent: number; mode: string; partNumber?: number; partCount?: number }) => {
          const part =
            p.mode === "multipart" && p.partNumber && p.partCount
              ? ` · part ${p.partNumber}/${p.partCount}`
              : "";
          setAbProgress(`${label} ${p.percent}% (${p.mode})${part}`);
        };
      const raw = await uploadFileDirectToR2(rawFile, "ab-demos", {
        signal: controller.signal,
        onProgress: track("Deck A"),
      });
      const master = await uploadFileDirectToR2(masterFile, "ab-demos", {
        signal: controller.signal,
        onProgress: track("Deck B"),
      });
      setAbProgress("Saving…");
      const response = await fetch("/api/admin/ab-demos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: abTitle.trim() || "A/B Monitor",
          rawKey: raw.key,
          rawUrl: raw.url,
          masterKey: master.key,
          masterUrl: master.url,
        }),
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(`[save] ${formatHttpError(response, data, "A/B upload failed.")}`);
        return;
      }
      setNote("A/B audio pair uploaded and set active on the dual-deck.");
      setRawFile(null);
      setMasterFile(null);
      setAbProgress("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "A/B upload request failed.");
    } finally {
      setAbPending(false);
      abAbortRef.current = null;
    }
  }

  async function onUploadVideo(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNote("");
    if (vTitle.trim().length < 2) {
      setError("Add a video preview title.");
      return;
    }
    if (!videoFile && !videoUrl.trim()) {
      setError("Upload an MP4/WebM or paste a Video URL.");
      return;
    }
    videoAbortRef.current?.abort();
    const controller = new AbortController();
    videoAbortRef.current = controller;
    setVideoPending(true);
    setVideoProgress("Starting…");
    try {
      let videoKey: string | undefined;
      let uploadedVideoUrl = videoUrl.trim();
      let thumbnailKey: string | undefined;
      let thumbnailUrl: string | undefined;

      const track =
        (label: string) =>
        (p: { percent: number; mode: string; partNumber?: number; partCount?: number }) => {
          const part =
            p.mode === "multipart" && p.partNumber && p.partCount
              ? ` · part ${p.partNumber}/${p.partCount}`
              : "";
          setVideoProgress(`${label} ${p.percent}% (${p.mode})${part}`);
        };

      if (videoFile) {
        const uploaded = await uploadFileDirectToR2(videoFile, "clips", {
          signal: controller.signal,
          onProgress: track("Video"),
        });
        videoKey = uploaded.key;
        uploadedVideoUrl = uploaded.url;
      }
      if (thumbFile) {
        const uploaded = await uploadFileDirectToR2(thumbFile, "covers", {
          signal: controller.signal,
          onProgress: track("Thumbnail"),
        });
        thumbnailKey = uploaded.key;
        thumbnailUrl = uploaded.url;
      }

      setVideoProgress("Saving…");
      const response = await fetch("/api/admin/video-previews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: vTitle.trim(),
          category,
          aspect,
          featured,
          videoUrl: uploadedVideoUrl || undefined,
          videoKey,
          thumbnailUrl,
          thumbnailKey,
          caseFormat,
          caseDeliverables,
          caseTurnaround,
          caseResult,
          ogTitle: ogTitle.trim() || vTitle.trim(),
          ogDescription,
          ogImageUrl: thumbnailUrl,
        }),
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(`[save] ${formatHttpError(response, data, "Video preview upload failed.")}`);
        return;
      }
      setNote("Video preview saved.");
      setVTitle("");
      setVideoUrl("");
      setVideoFile(null);
      setThumbFile(null);
      setCaseFormat("");
      setCaseDeliverables("");
      setCaseTurnaround("");
      setCaseResult("");
      setOgTitle("");
      setOgDescription("");
      setVideoProgress("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video preview upload request failed.");
    } finally {
      setVideoPending(false);
      videoAbortRef.current = null;
    }
  }

  const [editingPreview, setEditingPreview] = useState<VideoPreview | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] = useState<VideoPreviewCategory>("clip");
  const [editAspect, setEditAspect] = useState<VideoAspect>("9:16");
  const [editFeatured, setEditFeatured] = useState(true);
  const [editCaseFormat, setEditCaseFormat] = useState("");
  const [editCaseDeliverables, setEditCaseDeliverables] = useState("");
  const [editCaseTurnaround, setEditCaseTurnaround] = useState("");
  const [editCaseResult, setEditCaseResult] = useState("");
  const [editOgTitle, setEditOgTitle] = useState("");
  const [editOgDescription, setEditOgDescription] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  function openEditPreview(item: VideoPreview) {
    setEditingPreview(item);
    setEditTitle(item.title);
    setEditCategory(item.category);
    setEditAspect(item.aspect_ratio);
    setEditFeatured(item.is_featured);
    setEditCaseFormat(item.case_format ?? "");
    setEditCaseDeliverables(item.case_deliverables ?? "");
    setEditCaseTurnaround(item.case_turnaround ?? "");
    setEditCaseResult(item.case_result ?? "");
    setEditOgTitle(item.og_title ?? "");
    setEditOgDescription(item.og_description ?? "");
  }

  async function savePreviewEdit() {
    if (!editingPreview) return;
    setEditSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/video-previews/${editingPreview.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle.trim(),
          category: editCategory,
          aspect: editAspect,
          is_featured: editFeatured,
          case_format: editCaseFormat,
          case_deliverables: editCaseDeliverables,
          case_turnaround: editCaseTurnaround,
          case_result: editCaseResult,
          og_title: editOgTitle,
          og_description: editOgDescription,
          og_image_url: editingPreview.og_image_url || editingPreview.thumbnail_url,
        }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(formatHttpError(response, data, "Could not update preview."));
        return;
      }
      setNote("Video preview updated.");
      setEditingPreview(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setEditSaving(false);
    }
  }

  async function toggleFeatured(item: VideoPreview) {
    setError("");
    const response = await fetch(`/api/admin/video-previews/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_featured: !item.is_featured }),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(formatHttpError(response, data, "Could not update featured flag."));
      return;
    }
    await load();
  }

  async function movePreview(id: string, direction: "up" | "down") {
    setError("");
    const response = await fetch(`/api/admin/video-previews/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ move: direction }),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(formatHttpError(response, data, "Could not reorder preview."));
      return;
    }
    await load();
  }

  async function setPreviewVisibility(id: string, visibility: "hide" | "show") {
    setError("");
    const response = await fetch(`/api/admin/video-previews/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visibility }),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(formatHttpError(response, data, "Could not update visibility."));
      return;
    }
    setNote(visibility === "hide" ? "Preview hidden from /book." : "Preview restored.");
    await load();
  }

  async function removePreview(id: string) {
    if (!window.confirm("Delete this video preview? Soft-deletes the row and removes R2 object(s).")) return;
    setError("");
    const response = await fetch(`/api/admin/video-previews/${id}`, { method: "DELETE" });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(formatHttpError(response, data, "Could not delete preview."));
      return;
    }
    setNote("Preview deleted (soft-delete + R2 cleaned when present).");
    await load();
  }

  async function setDemoActive(id: string, is_active: boolean) {
    setError("");
    const response = await fetch(`/api/admin/ab-demos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active }),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(formatHttpError(response, data, "Could not update A/B demo."));
      return;
    }
    await load();
  }

  async function moveDemo(id: string, direction: "up" | "down") {
    setError("");
    const response = await fetch(`/api/admin/ab-demos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ move: direction }),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(formatHttpError(response, data, "Could not reorder A/B demo."));
      return;
    }
    await load();
  }

  async function setDemoVisibility(id: string, visibility: "hide" | "show") {
    setError("");
    const response = await fetch(`/api/admin/ab-demos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visibility }),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(formatHttpError(response, data, "Could not update visibility."));
      return;
    }
    setNote(visibility === "hide" ? "A/B demo hidden." : "A/B demo restored.");
    await load();
  }

  async function removeDemo(id: string, title: string) {
    if (!window.confirm(`Delete A/B demo “${title}”? Soft-deletes and removes R2 audio objects.`)) return;
    setError("");
    const response = await fetch(`/api/admin/ab-demos/${id}`, { method: "DELETE" });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(formatHttpError(response, data, "Could not delete A/B demo."));
      return;
    }
    setNote("A/B demo deleted (soft-delete + R2 cleaned when present).");
    await load();
  }

  const fileInput =
    "block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white";

  return (
    <section
      className={
        compact
          ? "space-y-4"
          : "rounded-2xl border border-white/15 bg-[#0d0d11]/88 p-5 backdrop-blur-xl"
      }
    >
      {!compact ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] text-[#E11D2E] uppercase">Master Owner</p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-foreground">Media Previews</h2>
            <p className="mt-1 max-w-2xl text-sm text-secondary">
              Upload A/B deck audio and video/clip showcase samples. Featured videos appear on{" "}
              <Link href="/book?tab=video" className="font-semibold text-[#E11D2E] hover:underline">
                Book Me → Video Production &amp; Clips
              </Link>
              .
            </p>
          </div>
          <button type="button" className={ghostButton + " h-9 px-3 text-xs"} onClick={() => void load()}>
            Refresh
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold tracking-wide text-[#C81D48] uppercase">Media Previews</p>
          <button type="button" className={ghostButton + " h-8 px-3 text-xs"} onClick={() => void load()}>
            Refresh
          </button>
        </div>
      )}

      {error ? (
        <div className="mt-4">
          <Banner tone="error">{error}</Banner>
        </div>
      ) : null}
      {note ? (
        <div className="mt-4">
          <Banner tone="ok">{note}</Banner>
        </div>
      ) : null}

      <div className="mt-4 space-y-4">
        <OccSubTabBar
          aria-label="Media preview sections"
          items={[
            { id: "ab", label: "A/B Audio", shortLabel: "A/B", badge: String(demos.length) },
            { id: "video", label: "Video Upload", shortLabel: "Video" },
            {
              id: "library",
              label: "Video Library",
              shortLabel: "Library",
              badge: String(previews.length),
            },
          ]}
          value={sub}
          onChange={setSub}
        />

        <OccSubPanel when="ab" active={sub}>
        <form onSubmit={onUploadAb} className="space-y-3 rounded-2xl border border-white/15 bg-black/30 p-4">
          <h3 className="font-display text-lg font-semibold text-foreground">Upload A/B Audio Pair</h3>
          <p className="text-xs text-secondary">Deck A Raw + Deck B Mastered → R2 + active `ab_demos` row.</p>
          <Field label="Title" htmlFor="ab-title">
            <input id="ab-title" className={inputClass} value={abTitle} onChange={(e) => setAbTitle(e.target.value)} />
          </Field>
          <Field label="Deck A · Raw (WAV/MP3)" htmlFor="ab-raw">
            <input
              id="ab-raw"
              type="file"
              accept="audio/*"
              className={fileInput}
              onChange={(e) => setRawFile(e.target.files?.[0] ?? null)}
            />
          </Field>
          <Field label="Deck B · Mastered (WAV/MP3)" htmlFor="ab-master">
            <input
              id="ab-master"
              type="file"
              accept="audio/*"
              className={fileInput}
              onChange={(e) => setMasterFile(e.target.files?.[0] ?? null)}
            />
          </Field>
          {abPending && abProgress ? <p className="text-xs text-secondary">{abProgress}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={abPending}>
              {abPending ? "Uploading…" : "Upload A/B pair"}
            </button>
            {abPending ? (
              <button
                type="button"
                className={ghostButton}
                onClick={() => {
                  abAbortRef.current?.abort();
                  setAbPending(false);
                  setAbProgress("");
                  setError("A/B upload cancelled. Multipart sessions aborted when possible.");
                }}
              >
                Cancel
              </button>
            ) : null}
          </div>
          {demos.length ? (
            <ul className="space-y-2 border-t border-white/10 pt-3">
              {demos.map((demo) => (
                <li key={demo.id} className="rounded-xl border border-white/10 bg-black/40 px-3 py-2">
                  <p className="text-sm font-semibold text-foreground">{demo.title}</p>
                  <p className="text-[11px] text-muted">
                    {demo.is_active ? "Active" : "Inactive"}
                    {demo.is_hidden || demo.hidden_at ? " · hidden" : ""}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      className={ghostButton + " h-7 px-2 text-[11px]"}
                      onClick={() => void setDemoActive(demo.id, !demo.is_active)}
                    >
                      {demo.is_active ? "Deactivate" : "Set active"}
                    </button>
                    <button type="button" className={ghostButton + " h-7 px-2 text-[11px]"} onClick={() => void moveDemo(demo.id, "up")}>
                      ↑
                    </button>
                    <button type="button" className={ghostButton + " h-7 px-2 text-[11px]"} onClick={() => void moveDemo(demo.id, "down")}>
                      ↓
                    </button>
                    <button
                      type="button"
                      className={ghostButton + " h-7 px-2 text-[11px]"}
                      onClick={() =>
                        void setDemoVisibility(demo.id, demo.is_hidden || demo.hidden_at ? "show" : "hide")
                      }
                    >
                      {demo.is_hidden || demo.hidden_at ? "Restore" : "Hide"}
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-7 items-center rounded-full border border-[#E11D2E]/45 px-2 text-[11px] font-semibold text-[#E11D2E]"
                      onClick={() => void removeDemo(demo.id, demo.title)}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </form>
        </OccSubPanel>

        <OccSubPanel when="video" active={sub}>
        <form onSubmit={onUploadVideo} className="space-y-3 rounded-2xl border border-white/15 bg-black/30 p-4">
          <h3 className="font-display text-lg font-semibold text-foreground">Upload Video / Clip Preview</h3>
          <p className="text-xs text-secondary">MP4/WebM to R2 or external URL → `video_previews`.</p>
          <Field label="Title" htmlFor="vp-title">
            <input id="vp-title" className={inputClass} value={vTitle} onChange={(e) => setVTitle(e.target.value)} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category" htmlFor="vp-cat">
              <select
                id="vp-cat"
                className={inputClass}
                value={category}
                onChange={(e) => setCategory(e.target.value as VideoPreviewCategory)}
              >
                <option value="clip">clip (Short-Form)</option>
                <option value="visualizer">visualizer</option>
                <option value="edit">edit</option>
              </select>
            </Field>
            <Field label="Aspect" htmlFor="vp-aspect">
              <select
                id="vp-aspect"
                className={inputClass}
                value={aspect}
                onChange={(e) => setAspect(e.target.value as VideoAspect)}
              >
                <option value="9:16">9:16</option>
                <option value="16:9">16:9</option>
              </select>
            </Field>
          </div>
          <Field label="Video file (MP4/WebM)" htmlFor="vp-file">
            <input
              id="vp-file"
              type="file"
              accept="video/mp4,video/webm,.mp4,.webm"
              className={fileInput}
              onChange={(e) => setVideoFile(e.target.files?.[0] ?? null)}
            />
          </Field>
          <Field label="Or Video URL (YouTube / TikTok / IG / direct)" htmlFor="vp-url">
            <input
              id="vp-url"
              className={inputClass}
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://"
            />
          </Field>
          <Field label="Thumbnail (optional — fallback if embed fails)" htmlFor="vp-thumb">
            <input
              id="vp-thumb"
              type="file"
              accept="image/*"
              className={fileInput}
              onChange={(e) => setThumbFile(e.target.files?.[0] ?? null)}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Case study · Format" htmlFor="vp-format">
              <input id="vp-format" className={inputClass} value={caseFormat} onChange={(e) => setCaseFormat(e.target.value)} placeholder="9:16 Reel" />
            </Field>
            <Field label="Deliverables" htmlFor="vp-deliverables">
              <input id="vp-deliverables" className={inputClass} value={caseDeliverables} onChange={(e) => setCaseDeliverables(e.target.value)} placeholder="1 cut + captions" />
            </Field>
            <Field label="Turnaround" htmlFor="vp-turnaround">
              <input id="vp-turnaround" className={inputClass} value={caseTurnaround} onChange={(e) => setCaseTurnaround(e.target.value)} placeholder="48h" />
            </Field>
            <Field label="Result" htmlFor="vp-result">
              <input id="vp-result" className={inputClass} value={caseResult} onChange={(e) => setCaseResult(e.target.value)} placeholder="Booked mix + clips" />
            </Field>
            <Field label="OG title" htmlFor="vp-og-title">
              <input id="vp-og-title" className={inputClass} value={ogTitle} onChange={(e) => setOgTitle(e.target.value)} placeholder="Defaults to title" />
            </Field>
            <Field label="OG description" htmlFor="vp-og-desc">
              <input id="vp-og-desc" className={inputClass} value={ogDescription} onChange={(e) => setOgDescription(e.target.value)} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm text-secondary">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
              className="h-4 w-4 accent-gold"
            />
            Featured / Visible on Book Me
          </label>
          {videoPending && videoProgress ? <p className="text-xs text-secondary">{videoProgress}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={videoPending}>
              {videoPending ? "Uploading…" : "Upload video preview"}
            </button>
            {videoPending ? (
              <button
                type="button"
                className={ghostButton}
                onClick={() => {
                  videoAbortRef.current?.abort();
                  setVideoPending(false);
                  setVideoProgress("");
                  setError("Video upload cancelled. Multipart sessions aborted when possible.");
                }}
              >
                Cancel
              </button>
            ) : null}
          </div>
        </form>
        </OccSubPanel>

        <OccSubPanel when="library" active={sub}>
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-foreground">Uploaded video previews</h3>
            <Link href="/book?tab=video" className="text-sm font-semibold text-[#E11D2E] hover:underline">
              Verify on /book → Video
            </Link>
          </div>
          <ul className="mt-3 space-y-2">
            {previews.length === 0 ? (
              <li className="rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-sm text-muted">
                No video previews yet.
              </li>
            ) : (
              previews.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/30 px-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">{item.title}</p>
                    <p className="text-xs text-secondary">
                      {item.category} · {item.aspect_ratio} ·{" "}
                      {item.is_featured ? "Featured" : "Unfeatured"}
                      {item.is_hidden || item.hidden_at ? " · hidden" : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={ghostButton + " h-8 px-3 text-xs"} onClick={() => openEditPreview(item)}>
                      Edit
                    </button>
                    <button type="button" className={ghostButton + " h-8 px-3 text-xs"} onClick={() => void movePreview(item.id, "up")}>
                      ↑
                    </button>
                    <button type="button" className={ghostButton + " h-8 px-3 text-xs"} onClick={() => void movePreview(item.id, "down")}>
                      ↓
                    </button>
                    <button
                      type="button"
                      className={ghostButton + " h-8 px-3 text-xs"}
                      onClick={() => void toggleFeatured(item)}
                    >
                      {item.is_featured ? "Unfeature" : "Feature"}
                    </button>
                    <button
                      type="button"
                      className={ghostButton + " h-8 px-3 text-xs"}
                      onClick={() =>
                        void setPreviewVisibility(
                          item.id,
                          item.is_hidden || item.hidden_at ? "show" : "hide",
                        )
                      }
                    >
                      {item.is_hidden || item.hidden_at ? "Restore" : "Hide"}
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-8 items-center rounded-full border border-[#E11D2E]/45 px-3 text-xs font-semibold text-[#E11D2E] hover:bg-[#E11D2E]/10"
                      onClick={() => void removePreview(item.id)}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))
            )}
          </ul>
        </div>
        </OccSubPanel>
      </div>

      {editingPreview ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center p-4 sm:items-center">
          <button
            type="button"
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            aria-label="Close"
            onClick={() => setEditingPreview(null)}
          />
          <div className="relative z-10 w-full max-w-lg space-y-3 rounded-2xl border border-white/12 bg-[#0D0D0D] p-4 shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
            <h3 className="font-display text-lg font-semibold text-foreground">Edit video preview</h3>
            <Field label="Title" htmlFor="edit-vp-title">
              <input id="edit-vp-title" className={inputClass} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Category" htmlFor="edit-vp-cat">
                <select
                  id="edit-vp-cat"
                  className={inputClass}
                  value={editCategory}
                  onChange={(e) => {
                    const next = e.target.value as VideoPreviewCategory;
                    setEditCategory(next);
                    setEditAspect(defaultAspectForCategory(next));
                  }}
                >
                  <option value="clip">clip</option>
                  <option value="visualizer">visualizer</option>
                  <option value="edit">edit</option>
                </select>
              </Field>
              <Field label="Aspect" htmlFor="edit-vp-aspect">
                <select
                  id="edit-vp-aspect"
                  className={inputClass}
                  value={editAspect}
                  onChange={(e) => setEditAspect(e.target.value as VideoAspect)}
                >
                  <option value="9:16">9:16</option>
                  <option value="16:9">16:9</option>
                </select>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Format" htmlFor="edit-vp-format">
                <input id="edit-vp-format" className={inputClass} value={editCaseFormat} onChange={(e) => setEditCaseFormat(e.target.value)} />
              </Field>
              <Field label="Deliverables" htmlFor="edit-vp-deliv">
                <input id="edit-vp-deliv" className={inputClass} value={editCaseDeliverables} onChange={(e) => setEditCaseDeliverables(e.target.value)} />
              </Field>
              <Field label="Turnaround" htmlFor="edit-vp-turn">
                <input id="edit-vp-turn" className={inputClass} value={editCaseTurnaround} onChange={(e) => setEditCaseTurnaround(e.target.value)} />
              </Field>
              <Field label="Result" htmlFor="edit-vp-result">
                <input id="edit-vp-result" className={inputClass} value={editCaseResult} onChange={(e) => setEditCaseResult(e.target.value)} />
              </Field>
              <Field label="OG title" htmlFor="edit-vp-og-title">
                <input id="edit-vp-og-title" className={inputClass} value={editOgTitle} onChange={(e) => setEditOgTitle(e.target.value)} />
              </Field>
              <Field label="OG description" htmlFor="edit-vp-og-desc">
                <input id="edit-vp-og-desc" className={inputClass} value={editOgDescription} onChange={(e) => setEditOgDescription(e.target.value)} />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm text-secondary">
              <input type="checkbox" checked={editFeatured} onChange={(e) => setEditFeatured(e.target.checked)} className="accent-[#E11D2E]" />
              Featured on Book Me TV
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={primaryButton} disabled={editSaving} onClick={() => void savePreviewEdit()}>
                {editSaving ? "Saving…" : "Save"}
              </button>
              <button type="button" className={ghostButton} onClick={() => setEditingPreview(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
