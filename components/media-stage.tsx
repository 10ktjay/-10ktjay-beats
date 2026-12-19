"use client";

import type { MediaAttachment } from "@/lib/hub";

export function MediaStage({ media }: { media: MediaAttachment[] }) {
  if (!media.length) {
    return <p className="rounded-xl border border-dashed border-line bg-canvas px-3 py-6 text-sm text-muted">No media attached.</p>;
  }

  return (
    <div className="space-y-3">
      {media.map((item, index) => {
        const key = `${item.type}-${index}-${item.url}`;
        if (item.type === "audio") {
          return (
            <audio key={key} controls className="w-full" src={item.url}>
              <track kind="captions" />
            </audio>
          );
        }
        if (item.type === "video") {
          return (
            <video key={key} controls className="max-h-72 w-full rounded-xl bg-black" src={item.url}>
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
        return (
          <a
            key={key}
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-3 py-3 text-sm font-semibold text-gold hover:underline"
          >
            <span className="truncate">{item.name || "Open link"}</span>
            <span aria-hidden="true">↗</span>
          </a>
        );
      })}
    </div>
  );
}
