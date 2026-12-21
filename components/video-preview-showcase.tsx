"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  caseStudyFromPreview,
  categoryLabel,
  classifyVideoUrl,
  hasCaseStudyTags,
  packageIdForCategory,
  type VideoPreview,
  type VideoPreviewCategory,
} from "@/lib/video-previews";
import { cx } from "@/lib/format";
import { primaryButton } from "@/components/ui";

type FilterId = "all" | "clips" | "widescreen";

const FILTERS: { id: FilterId; label: string; short: string }[] = [
  { id: "all", label: "All", short: "All" },
  { id: "clips", label: "Video Clips · 9:16", short: "9:16" },
  { id: "widescreen", label: "Long-Form · 16:9", short: "16:9" },
];

const CYCLE_MS = 9000;

export function VideoPreviewShowcase({
  onBookStyle,
}: {
  onBookStyle: (packageId: string) => void;
}) {
  const [previews, setPreviews] = useState<VideoPreview[]>([]);
  const [filter, setFilter] = useState<FilterId>("all");
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [pausedByUser, setPausedByUser] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hoverRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/video-previews")
      .then((res) => res.json())
      .then((data: { ok?: boolean; previews?: VideoPreview[] }) => {
        if (cancelled) return;
        const rows = [...(data.previews ?? [])].sort(
          (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || b.created_at.localeCompare(a.created_at),
        );
        setPreviews(rows);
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
      if (filter === "widescreen") return item.aspect_ratio === "16:9" && item.category !== "clip";
      return true;
    });
  }, [filter, previews]);

  useEffect(() => {
    setIndex(0);
  }, [filter]);

  const active = filtered[index] ?? filtered[0] ?? null;
  const count = filtered.length;
  const tags = active ? caseStudyFromPreview(active) : null;
  const showTags = tags ? hasCaseStudyTags(tags) : false;
  const displayTitle = active ? active.og_title || active.title : "";
  const displayDescription = active?.og_description?.trim() || "";
  const thumb = active ? active.thumbnail_url || active.og_image_url || null : null;

  const go = useCallback(
    (delta: number) => {
      if (count < 1) return;
      setIndex((current) => (current + delta + count) % count);
      setPausedByUser(true);
      setPlaying(false);
    },
    [count],
  );

  useEffect(() => {
    if (!playing || pausedByUser || count < 2) return;
    const timer = window.setInterval(() => {
      if (hoverRef.current) return;
      setIndex((current) => (current + 1) % count);
    }, CYCLE_MS);
    return () => window.clearInterval(timer);
  }, [playing, pausedByUser, count, index]);

  useEffect(() => {
    const node = videoRef.current;
    if (!node) return;
    node.muted = muted;
    if (playing) void node.play().catch(() => undefined);
    else node.pause();
  }, [active?.id, muted, playing]);

  if (loaded && previews.length === 0) {
    return (
      <section className="mt-6 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5 backdrop-blur-xl">
        <p className="text-xs font-semibold tracking-wide text-[#E11D2E] uppercase">Video &amp; Clips Preview</p>
        <h3 className="mt-1 font-display text-xl font-semibold text-foreground">Showcase coming soon</h3>
        <p className="mt-2 text-sm text-secondary">
          Video clip 9:16 and long-form 16:9 case studies will land here once the owner publishes previews.
        </p>
      </section>
    );
  }

  const classified = active ? classifyVideoUrl(active.video_url) : null;
  const isPortrait = active?.aspect_ratio === "9:16";

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-xs font-semibold tracking-wide text-[#E11D2E] uppercase">10K TV · Case studies</p>
        <div className="flex max-w-full flex-wrap gap-2" role="tablist" aria-label="Preview aspect ratio">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              onClick={() => {
                setFilter(item.id);
                setPausedByUser(true);
                setPlaying(false);
              }}
              className={cx(
                "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                filter === item.id
                  ? "border-[#E11D2E] bg-[#E11D2E]/20 text-[#FF5C7C] shadow-[0_0_16px_rgba(225,29,46,0.28)]"
                  : "border-white/[0.08] bg-white/[0.03] text-secondary backdrop-blur-xl hover:border-white/[0.12] hover:text-foreground",
              )}
            >
              <span className="sm:hidden">{item.short}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {active ? (
        <div
          className="mt-5"
          onMouseEnter={() => {
            hoverRef.current = true;
          }}
          onMouseLeave={() => {
            hoverRef.current = false;
          }}
        >
          {/* Flat-screen TV frame */}
          <div className="mx-auto w-full max-w-4xl min-w-0">
            <div className="relative rounded-[1.15rem] border border-white/[0.08] bg-[var(--liquid-panel-solid)] p-2 shadow-[0_0_0_1px_rgba(225,29,46,0.18),0_0_40px_rgba(225,29,46,0.16),0_24px_64px_rgba(0,0,0,0.65)] sm:rounded-[1.35rem] sm:p-3">
              <div className="absolute inset-x-6 top-1 h-px bg-gradient-to-r from-transparent via-[#E11D2E]/50 to-transparent sm:inset-x-10" />
              <div className="overflow-hidden rounded-[0.85rem] border border-white/10 bg-black sm:rounded-[0.95rem]">
                <div className="relative aspect-video w-full min-h-[12rem] bg-[#080808]">
                  {isPortrait ? (
                    <div className="absolute inset-0 overflow-hidden">
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumb}
                          alt=""
                          className="h-full w-full scale-110 object-cover opacity-35 blur-2xl"
                        />
                      ) : (
                        <div className="h-full w-full bg-gradient-to-br from-[#E11D2E]/25 via-[#0D0D0D] to-black" />
                      )}
                      <div className="absolute inset-0 bg-black/55" />
                    </div>
                  ) : null}

                  <div
                    className={cx(
                      "absolute inset-0 flex items-center justify-center",
                      isPortrait ? "px-[28%] sm:px-[32%]" : "",
                    )}
                  >
                    {classified?.kind === "youtube" && classified.embedUrl ? (
                      <iframe
                        key={active.id}
                        title={displayTitle}
                        src={`${classified.embedUrl}${classified.embedUrl.includes("?") ? "&" : "?"}autoplay=1&mute=${muted ? 1 : 0}`}
                        className={cx("h-full w-full", isPortrait ? "aspect-[9/16] max-h-full rounded-sm" : "")}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    ) : classified?.kind === "direct" ? (
                      <video
                        key={active.id}
                        ref={videoRef}
                        src={active.video_url}
                        poster={thumb ?? undefined}
                        muted={muted}
                        playsInline
                        autoPlay={playing}
                        loop
                        className={cx(
                          "bg-black",
                          isPortrait
                            ? "h-full max-h-full w-auto max-w-full object-contain"
                            : "h-full w-full object-contain",
                        )}
                      />
                    ) : (
                      <div className="space-y-3 p-6 text-center">
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt={displayTitle}
                            className="mx-auto max-h-40 rounded-md object-cover"
                          />
                        ) : null}
                        <p className="text-sm text-secondary">External preview</p>
                        <a
                          href={active.video_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex text-sm font-semibold text-[#E11D2E] hover:underline"
                        >
                          Open video link
                        </a>
                      </div>
                    )}
                  </div>

                  <div className="pointer-events-none absolute top-3 left-3 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 text-[10px] font-bold tracking-wide text-[#FF5C7C] uppercase backdrop-blur-md">
                    {categoryLabel(active.category as VideoPreviewCategory)} · {active.aspect_ratio}
                  </div>
                </div>
              </div>

              {/* Thin bezel / status bar */}
              <div className="mt-2 space-y-2 px-1">
                <div className="flex items-center justify-between gap-3">
                  <p className="truncate text-sm font-semibold text-foreground">{displayTitle}</p>
                  <span className="shrink-0 text-[10px] tracking-[0.2em] text-muted uppercase">10K TV</span>
                </div>
                {displayDescription ? (
                  <p className="line-clamp-2 text-xs leading-5 text-secondary">{displayDescription}</p>
                ) : null}
                {showTags && tags ? (
                  <dl className="grid grid-cols-2 gap-2 border-t border-white/10 pt-2 text-[11px] sm:grid-cols-4">
                    {tags.format ? (
                      <div>
                        <dt className="text-muted uppercase">Format</dt>
                        <dd className="text-secondary">{tags.format}</dd>
                      </div>
                    ) : null}
                    {tags.deliverables ? (
                      <div>
                        <dt className="text-muted uppercase">Deliverables</dt>
                        <dd className="text-secondary">{tags.deliverables}</dd>
                      </div>
                    ) : null}
                    {tags.turnaround ? (
                      <div>
                        <dt className="text-muted uppercase">Turnaround</dt>
                        <dd className="text-secondary">{tags.turnaround}</dd>
                      </div>
                    ) : null}
                    {tags.result ? (
                      <div>
                        <dt className="text-muted uppercase">Result</dt>
                        <dd className="text-secondary">{tags.result}</dd>
                      </div>
                    ) : null}
                  </dl>
                ) : null}
              </div>
            </div>

            {/* Stand */}
            <div className="mx-auto mt-1 flex w-28 flex-col items-center sm:w-36">
              <div className="h-3 w-10 rounded-b-md bg-gradient-to-b from-[#2a2a2a] to-[#121212] sm:h-4 sm:w-12" />
              <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-transparent via-[#E11D2E]/45 to-transparent blur-[1px]" />
              <div className="mt-0.5 h-1 w-[85%] rounded-full bg-[#1a1a1a]" />
            </div>
          </div>

          {/* Controls */}
          <div className="mx-auto mt-4 flex max-w-4xl flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="h-9 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 text-xs font-semibold text-secondary transition hover:border-white/[0.12] hover:text-foreground"
                onClick={() => go(-1)}
              >
                Prev
              </button>
              <button
                type="button"
                className="h-9 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 text-xs font-semibold text-secondary transition hover:border-white/[0.12] hover:text-foreground"
                onClick={() => {
                  setPausedByUser(false);
                  setPlaying((value) => !value);
                }}
              >
                {playing && !pausedByUser ? "Pause" : "Auto-cycle"}
              </button>
              <button
                type="button"
                className="h-9 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 text-xs font-semibold text-secondary transition hover:border-white/[0.12] hover:text-foreground"
                onClick={() => setMuted((value) => !value)}
              >
                {muted ? "Unmute" : "Mute"}
              </button>
              <button
                type="button"
                className="h-9 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 text-xs font-semibold text-secondary transition hover:border-white/[0.12] hover:text-foreground"
                onClick={() => go(1)}
              >
                Next
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                {filtered.map((item, dotIndex) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={`Show ${item.og_title || item.title}`}
                    onClick={() => {
                      setIndex(dotIndex);
                      setPausedByUser(true);
                      setPlaying(false);
                    }}
                    className={cx(
                      "h-2 w-2 rounded-full transition",
                      dotIndex === index
                        ? "bg-[#E11D2E] shadow-[0_0_10px_rgba(225,29,46,0.7)]"
                        : "bg-white/25 hover:bg-white/50",
                    )}
                  />
                ))}
              </div>
              <button
                type="button"
                className={primaryButton + " h-9 px-4 text-xs"}
                onClick={() => onBookStyle(packageIdForCategory(active.category))}
              >
                Book This Style
              </button>
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-secondary">
          No {filter === "clips" ? "9:16" : filter === "widescreen" ? "16:9" : ""} previews match this filter yet.
        </p>
      )}
    </section>
  );
}
