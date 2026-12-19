"use client";

import { useMemo, useState } from "react";
import { validateExternalLink, type LinkPreview } from "@/lib/link-preview";
import { ghostButton, primaryButton } from "@/components/ui";

export function LinkLivePreview({ url }: { url: string }) {
  const preview = useMemo(() => {
    const trimmed = url.trim();
    if (!trimmed) return null;
    return validateExternalLink(trimmed);
  }, [url]);

  if (!preview) return null;
  if (!preview.ok) {
    return <p className="mt-2 text-xs text-[#FCA5A5]">{preview.error}</p>;
  }

  return <LinkPreviewCard preview={preview} />;
}

export function LinkPreviewCard({
  preview,
  compact,
}: {
  preview: LinkPreview;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div
        className={
          compact
            ? "mt-2 overflow-hidden rounded-xl border border-white/12 bg-[#0f0f13]/88 backdrop-blur-xl"
            : "mt-2 overflow-hidden rounded-2xl border border-white/12 bg-[#0f0f13]/88 shadow-[0_0_24px_rgba(158,16,50,0.15)] backdrop-blur-xl"
        }
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-3 py-2">
          <span className="rounded-full bg-[#C81D48]/15 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.12em] text-[#C81D48] uppercase">
            {preview.platform}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {preview.embedUrl ? (
              <button type="button" className={`${ghostButton} h-8 px-3 text-xs`} onClick={() => setOpen(true)}>
                Preview
              </button>
            ) : null}
            <a
              href={preview.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`${ghostButton} h-8 px-3 text-xs`}
            >
              Open in {preview.platform}
            </a>
          </div>
        </div>
        {preview.embedUrl && !compact ? (
          <div className="aspect-video w-full bg-black/60">
            <iframe
              title={`${preview.platform} preview`}
              src={preview.embedUrl}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <p className="truncate px-3 py-2.5 text-xs text-[#D1D5DB]">{preview.url}</p>
        )}
      </div>

      {open && preview.embedUrl ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <button type="button" className="absolute inset-0 bg-black/75 backdrop-blur-md" aria-label="Close preview" onClick={() => setOpen(false)} />
          <div className="relative z-10 w-full max-w-3xl overflow-hidden rounded-2xl border border-white/12 bg-[#08080d]/95 shadow-2xl backdrop-blur-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
              <p className="text-sm font-semibold text-[#F3F4F6]">{preview.platform} preview</p>
              <div className="flex gap-2">
                <a href={preview.url} target="_blank" rel="noopener noreferrer" className={`${primaryButton} h-9 px-3 text-xs`}>
                  Open in {preview.platform}
                </a>
                <button type="button" className={`${ghostButton} h-9 px-3 text-xs`} onClick={() => setOpen(false)}>
                  Close
                </button>
              </div>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                title={`${preview.platform} lightbox`}
                src={preview.embedUrl}
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
