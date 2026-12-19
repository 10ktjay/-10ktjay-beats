"use client";

import { useMemo, useState } from "react";
import type { MediaAttachment } from "@/lib/hub";
import { validateExternalLink } from "@/lib/link-preview";
import { LinkPreviewCard } from "@/components/link-live-preview";
import { ghostButton, primaryButton } from "@/components/ui";

export function MediaStage({ media }: { media: MediaAttachment[] }) {
  if (!media.length) {
    return (
      <p className="rounded-xl border border-dashed border-white/12 bg-[#0f0f13]/60 px-3 py-6 text-sm text-[#D1D5DB]">
        No media attached.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {media.map((item, index) => {
        const key = `${item.type}-${index}-${item.url}`;
        if (item.type === "audio") {
          return (
            <div key={key} className="rounded-xl border border-white/12 bg-[#0f0f13]/80 p-2 backdrop-blur-xl">
              <audio controls preload="metadata" className="w-full" src={item.url}>
                <track kind="captions" />
              </audio>
              {!item.url || item.url.startsWith("r2://") ? (
                <p className="mt-1 text-[11px] text-[#FCA5A5]">
                  Audio URL unavailable — ask the studio to confirm R2 public access.
                </p>
              ) : null}
            </div>
          );
        }
        if (item.type === "video") {
          return (
            <video key={key} controls preload="metadata" className="max-h-72 w-full rounded-xl bg-black" src={item.url}>
              <track kind="captions" />
            </video>
          );
        }
        if (item.type === "image") {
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
