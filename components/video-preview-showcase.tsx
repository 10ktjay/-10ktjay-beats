"use client";

import { useEffect, useMemo, useState } from "react";
import {
  categoryLabel,
  classifyVideoUrl,
  packageIdForCategory,
  type VideoPreview,
  type VideoPreviewCategory,
} from "@/lib/video-previews";
import { cx } from "@/lib/format";
import { primaryButton } from "@/components/ui";

type FilterId = "all" | "clips" | "widescreen";

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "clips", label: "Short-Form Clips (9:16)" },
  { id: "widescreen", label: "Visualizers & Edits (16:9)" },
];

export function VideoPreviewShowcase({
  onBookStyle,
}: {
  onBookStyle: (packageId: string) => void;
}) {
  const [previews, setPreviews] = useState<VideoPreview[]>([]);
  const [filter, setFilter] = useState<FilterId>("all");
  const [active, setActive] = useState<VideoPreview | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/video-previews")
      .then((res) => res.json())
      .then((data: { ok?: boolean; previews?: VideoPreview[] }) => {
        if (cancelled) return;
        setPreviews(data.previews ?? []);
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    return previews.filter((item) => {
      if (filter === "clips") return item.aspect_ratio === "9:16" || item.category === "clip";
      if (filter === "widescreen") return item.aspect_ratio === "16:9" || item.category !== "clip";
      return true;
    });
  }, [filter, previews]);

  if (loaded && previews.length === 0) {
    return (
      <section className="mt-6 rounded-2xl border border-white/15 bg-[#0d0d11]/88 p-5 backdrop-blur-xl">
        <p className="text-xs font-semibold tracking-wide text-[#FF5C7C] uppercase">Video &amp; Clips Preview</p>
        <h3 className="mt-1 font-display text-xl font-semibold text-foreground">Showcase coming soon</h3>
        <p className="mt-2 text-sm text-secondary">
          Sample short-form clips, visualizers, and color-grade edits will land here once the owner publishes previews.
        </p>
      </section>
    );
  }

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-[#FF5C7C] uppercase">Video &amp; Clips Preview</p>
          <h3 className="mt-1 font-display text-xl font-semibold text-foreground">Recent work samples</h3>
        </div>
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={cx(
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                filter === item.id
                  ? "border-[#C81D48] bg-[#C81D48]/20 text-[#FF5C7C] shadow-[0_0_16px_rgba(200,29,72,0.25)]"
                  : "border-white/15 bg-[#0d0d11]/88 text-secondary backdrop-blur-xl hover:border-[#C81D48]/40 hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => setActive(item)}
              className="group w-full overflow-hidden rounded-2xl border border-white/15 bg-[#0d0d11]/88 text-left backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-[#C81D48]/50 hover:shadow-[0_0_24px_rgba(158,16,50,0.25)]"
            >
              <div
                className={cx(
                  "relative w-full overflow-hidden bg-black/50",
                  item.aspect_ratio === "9:16" ? "aspect-[9/16] max-h-[420px]" : "aspect-video",
                )}
              >
                <PreviewThumb item={item} />
                <span className="absolute top-2 left-2 rounded-full border border-white/15 bg-black/70 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#FF5C7C] uppercase backdrop-blur-md">
                  {categoryLabel(item.category)}
                </span>
              </div>
              <div className="border-t border-white/10 px-3 py-3">
                <p className="truncate text-sm font-semibold text-foreground">{item.title}</p>
                <p className="mt-0.5 text-[11px] text-secondary">{item.aspect_ratio} · Tap to play</p>
              </div>
            </button>
          </li>
        ))}
      </ul>

      {active ? (
        <Lightbox
          item={active}
          onClose={() => setActive(null)}
          onBook={() => {
            onBookStyle(packageIdForCategory(active.category));
            setActive(null);
          }}
        />
      ) : null}
    </section>
  );
}

function PreviewThumb({ item }: { item: VideoPreview }) {
  const classified = classifyVideoUrl(item.video_url);

  if (item.thumbnail_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={item.thumbnail_url} alt="" className="h-full w-full object-cover opacity-90 transition group-hover:opacity-100" />
    );
  }

  if (classified.kind === "direct") {
    return (
      <video
        src={item.video_url}
        muted
        playsInline
        preload="metadata"
        className="h-full w-full object-cover"
        onMouseEnter={(event) => {
          void event.currentTarget.play().catch(() => undefined);
        }}
        onMouseLeave={(event) => {
          event.currentTarget.pause();
          event.currentTarget.currentTime = 0;
        }}
      />
    );
  }

  return (
    <div className="grid h-full place-items-center bg-gradient-to-br from-[#9E1032]/40 via-[#0d0d11] to-[#C81D48]/20">
      <span className="rounded-full border border-white/20 bg-black/50 px-3 py-1 text-xs font-semibold text-foreground backdrop-blur-md">
        ▶ Preview
      </span>
    </div>
  );
}

function Lightbox({
  item,
  onClose,
  onBook,
}: {
  item: VideoPreview;
  onClose: () => void;
  onBook: () => void;
}) {
  const classified = classifyVideoUrl(item.video_url);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <button type="button" className="absolute inset-0 bg-black/70 backdrop-blur-md" aria-label="Close preview" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="video-preview-title"
        className="relative z-10 w-full max-w-3xl overflow-hidden rounded-2xl border border-white/15 bg-[#0d0d11]/95 shadow-[0_24px_80px_rgba(0,0,0,0.65)] backdrop-blur-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold tracking-wide text-[#FF5C7C] uppercase">
              {categoryLabel(item.category as VideoPreviewCategory)} · {item.aspect_ratio}
            </p>
            <h4 id="video-preview-title" className="truncate font-display text-lg font-semibold text-foreground">
              {item.title}
            </h4>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-secondary hover:text-foreground">
            Close
          </button>
        </div>

        <div className={cx("bg-black", item.aspect_ratio === "9:16" ? "mx-auto max-h-[70vh] max-w-sm" : "w-full")}>
          {classified.kind === "youtube" && classified.embedUrl ? (
            <div className="aspect-video w-full">
              <iframe
                title={item.title}
                src={classified.embedUrl}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : classified.kind === "direct" ? (
            <video
              key={item.video_url}
              src={item.video_url}
              controls
              autoPlay
              playsInline
              className={cx("w-full bg-black", item.aspect_ratio === "9:16" ? "max-h-[70vh] object-contain" : "aspect-video")}
            />
          ) : (
            <div className="space-y-3 p-6 text-center">
              <p className="text-sm text-secondary">This preview opens on an external platform.</p>
              <a
                href={item.video_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex text-sm font-semibold text-[#FF5C7C] hover:underline"
              >
                Open video link
              </a>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 py-3">
          <p className="text-xs text-secondary">Like this look? Book the matching package below.</p>
          <button type="button" className={primaryButton} onClick={onBook}>
            Book This Style
          </button>
        </div>
      </div>
    </div>
  );
}
