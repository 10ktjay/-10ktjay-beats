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
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";

type AbDemo = {
  id: string;
  title: string;
  raw_url: string;
  master_url: string;
  is_active: boolean;
  created_at: string;
};

export function OwnerMediaPreviews({ compact }: { compact?: boolean }) {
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
        const uploaded = await uploadFileDirectToR2(videoFile, "videos", {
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
      setVideoProgress("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video preview upload request failed.");
    } finally {
      setVideoPending(false);
      videoAbortRef.current = null;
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

  async function removePreview(id: string) {
    if (!window.confirm("Delete this video preview?")) return;
    setError("");
    const response = await fetch(`/api/admin/video-previews/${id}`, { method: "DELETE" });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(formatHttpError(response, data, "Could not delete preview."));
      return;
    }
    await load();
  }

  const fileInput =
    "block w-full text-sm text-secondary file:mr-3 file:rounded-md file:border-0 file:bg-gold file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white";

  return (
    <section className="rounded-2xl border border-white/15 bg-[#0d0d11]/88 p-5 backdrop-blur-xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-[#FF5C7C] uppercase">Master Owner</p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-foreground">Media Previews</h2>
          <p className="mt-1 max-w-2xl text-sm text-secondary">
            Upload A/B deck audio and video/clip showcase samples. Featured videos appear on{" "}
            <Link href="/book?tab=video" className="font-semibold text-[#FF5C7C] hover:underline">
              Book Me → Video Production &amp; Clips
            </Link>
            .
          </p>
        </div>
        <button type="button" className={ghostButton + " h-9 px-3 text-xs"} onClick={() => void load()}>
          Refresh
        </button>
      </div>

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

      <div className={`mt-5 grid gap-4 ${compact ? "lg:grid-cols-1" : "lg:grid-cols-2"}`}>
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
          {demos[0] ? (
            <p className="text-[11px] text-muted">
              Active: {demos[0].title} · {new Date(demos[0].created_at).toLocaleDateString()}
            </p>
          ) : null}
        </form>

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
          <Field label="Thumbnail (optional)" htmlFor="vp-thumb">
            <input
              id="vp-thumb"
              type="file"
              accept="image/*"
              className={fileInput}
              onChange={(e) => setThumbFile(e.target.files?.[0] ?? null)}
            />
          </Field>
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
      </div>

      <div className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold text-foreground">Uploaded video previews</h3>
          <Link href="/book?tab=video" className="text-sm font-semibold text-[#FF5C7C] hover:underline">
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
                    {item.category} · {item.aspect_ratio} · {item.is_featured ? "Featured" : "Hidden"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={ghostButton + " h-8 px-3 text-xs"}
                    onClick={() => void toggleFeatured(item)}
                  >
                    {item.is_featured ? "Unfeature" : "Feature"}
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-8 items-center rounded-full border border-studio/50 px-3 text-xs font-semibold text-studio hover:bg-studio/10"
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
    </section>
  );
}
