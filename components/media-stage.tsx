"use client";

import { useMemo, useState } from "react";
import type { MediaAttachment } from "@/lib/hub";
import { validateExternalLink } from "@/lib/link-preview";
import { LinkPreviewCard } from "@/components/link-live-preview";
import { ghostButton, primaryButton } from "@/components/ui";

function identity(item: MediaAttachment) {
  if (item.r2_key) return `key:${item.r2_key}`;
  const url = typeof item.url === "string" ? item.url : "";
  if (url.startsWith("r2://")) return `key:${url.slice(5)}`;
  return `url:${url || "missing"}`;
}

function uniqueMedia(media: MediaAttachment[]) {
  const seen = new Set<string>();
  const out: MediaAttachment[] = [];
  for (const item of media) {
    const id = identity(item);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(item);
  }
  return out;
}

export function MediaStage({
  media,
  onMediaPlay,
}: {
  media: MediaAttachment[];
  /** Fires when the visitor starts audio/video — used to pause map auto-cycle. */
  onMediaPlay?: () => void;
}) {
  const items = useMemo(
    () => uniqueMedia(Array.isArray(media) ? media.filter((item) => item && typeof item.url === "string") : []),
    [media],
  );

  if (!items.length) {
    return (
      <p className="rounded-xl border border-dashed border-white/12 bg-[#0f0f13]/60 px-3 py-6 text-sm text-[#D1D5DB]">
        No media attached.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item, index) => {
        const key = `${item.type}-${index}-${identity(item)}`;
        if (item.type === "audio") {
          const playable =
            Boolean(item.url) &&
            typeof item.url === "string" &&
            /^https?:\/\//i.test(item.url) &&
            !item.url.startsWith("r2://");
          return (
            <div key={key} className="rounded-xl border border-white/12 bg-[#0f0f13]/80 p-2 backdrop-blur-xl">
              {playable ? (
                <audio
                  controls
                  preload="metadata"
                  className="w-full"
                  src={item.url}
                  onPlay={() => onMediaPlay?.()}
                >
                  <track kind="captions" />
                </audio>
              ) : (
                <p className="px-2 py-3 text-[11px] text-[#FCA5A5]">
                  Audio URL unavailable — set `NEXT_PUBLIC_R2_PUBLIC_URL` / `R2_PUBLIC_URL`, or confirm R2 credentials for signed playback.
                </p>
              )}
            </div>
          );
        }
        if (item.type === "video") {
          if (!/^https?:\/\//i.test(item.url) || item.url.startsWith("r2://")) {
            return (
              <p key={key} className="rounded-xl border border-white/12 px-3 py-3 text-[11px] text-[#FCA5A5]">
                Video URL unavailable.
              </p>
            );
          }
          return (
            <video
              key={key}
              controls
              preload="metadata"
              className="max-h-72 w-full rounded-xl bg-black"
              src={item.url}
              onPlay={() => onMediaPlay?.()}
            >
              <track kind="captions" />
            </video>
          );
        }
        if (item.type === "image") {
          if (!/^https?:\/\//i.test(item.url) || item.url.startsWith("r2://")) {
            return (
              <p key={key} className="rounded-xl border border-white/12 px-3 py-3 text-[11px] text-[#FCA5A5]">
                Image URL unavailable.
              </p>
            );
          }
          return (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={key} src={item.url} alt={item.name || "Submission image"} className="max-h-72 w-full rounded-xl object-cover" />
          );
        }
        return <FeedLinkCard key={key} url={item.url} name={item.name} />;
      })}
    </div>
  );
}

function FeedLinkCard({ url, name }: { url: string; name?: string | null }) {
  const preview = useMemo(() => validateExternalLink(url), [url]);
  const [open, setOpen] = useState(false);

  if (!preview.ok) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#0f0f13]/80 px-3 py-3 text-sm font-semibold text-[#C81D48]"
      >
        <span className="truncate">{name || "Open link"}</span>
        <span aria-hidden="true">↗</span>
      </a>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-white/12 bg-[#0f0f13]/88 backdrop-blur-xl">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <span className="rounded-full bg-[#C81D48]/15 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#C81D48] uppercase">
          {preview.platform}
        </span>
        <div className="flex gap-1.5">
          {preview.embedUrl ? (
            <button type="button" className={`${ghostButton} h-8 px-3 text-xs`} onClick={() => setOpen(true)}>
              Preview
            </button>
          ) : null}
          <a href={preview.url} target="_blank" rel="noopener noreferrer" className={`${ghostButton} h-8 px-3 text-xs`}>
            Open in {preview.platform}
          </a>
        </div>
      </div>
      {open && preview.embedUrl ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <button type="button" className="absolute inset-0 bg-black/75 backdrop-blur-md" aria-label="Close" onClick={() => setOpen(false)} />
          <div className="relative z-10 w-full max-w-3xl overflow-hidden rounded-2xl border border-white/12 bg-[#08080d]/95 backdrop-blur-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
              <p className="text-sm font-semibold text-[#F3F4F6]">{preview.platform}</p>
              <div className="flex gap-2">
                <a href={preview.url} target="_blank" rel="noopener noreferrer" className={`${primaryButton} h-9 px-3 text-xs`}>
                  Open in {preview.platform}
                </a>
                <button type="button" className={`${ghostButton} h-9 px-3 text-xs`} onClick={() => setOpen(false)}>
                  Close
                </button>
              </div>
            </div>
            <div className="aspect-video bg-black">
              <iframe
                title={preview.platform}
                src={preview.embedUrl}
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export { LinkPreviewCard };
