"use client";

import { useEffect, useMemo, useState } from "react";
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

export function VideoPreviewShowcase({
  onBookStyle,
}: {
  onBookStyle: (packageId: string) => void;
}) {
  const [previews, setPreviews] = useState<VideoPreview[]>([]);
  const [loaded, setLoaded] = useState(false);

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

  const shortForm = useMemo(
    () => previews.filter((item) => item.aspect_ratio === "9:16" || item.category === "clip"),
    [previews],
  );
  const longForm = useMemo(
    () => previews.filter((item) => item.aspect_ratio === "16:9" && item.category !== "clip"),
    [previews],
  );

  if (loaded && previews.length === 0) {
    return (
      <section className="mt-6 rounded-2xl border border-white/15 bg-[#0D0D0D]/90 p-5 backdrop-blur-xl">
        <p className="text-xs font-semibold tracking-wide text-[#E11D2E] uppercase">Video &amp; Clips Preview</p>
        <h3 className="mt-1 font-display text-xl font-semibold text-foreground">Showcase coming soon</h3>
        <p className="mt-2 text-sm text-secondary">
          Short-form 9:16 and long-form 16:9 case studies will land here once the owner publishes previews.
        </p>
      </section>
    );
  }

  return (
    <section className="mt-6 space-y-10">
      <PreviewRow
        eyebrow="Short-Form · 9:16"
        title="Clips & vertical cuts"
        items={shortForm}
        portrait
        onBookStyle={onBookStyle}
      />
      <PreviewRow
        eyebrow="Long-Form · 16:9"
        title="Visualizers & edits"
        items={longForm}
        portrait={false}
        onBookStyle={onBookStyle}
      />
    </section>
  );
}

function PreviewRow({
  eyebrow,
  title,
  items,
  portrait,
  onBookStyle,
}: {
  eyebrow: string;
  title: string;
  items: VideoPreview[];
  portrait: boolean;
  onBookStyle: (packageId: string) => void;
}) {
  if (items.length === 0) {
    return (
      <div>
        <p className="text-xs font-semibold tracking-wide text-[#E11D2E] uppercase">{eyebrow}</p>
        <h3 className="mt-1 font-display text-xl font-semibold text-foreground">{title}</h3>
        <p className="mt-2 text-sm text-secondary">No {portrait ? "9:16" : "16:9"} previews published yet.</p>
      </div>
    );
  }

  return (
    <div>
      <p className="text-xs font-semibold tracking-wide text-[#E11D2E] uppercase">{eyebrow}</p>
      <h3 className="mt-1 font-display text-xl font-semibold text-foreground">{title}</h3>
      <ul
        className={cx(
          "mt-4 gap-4",
          portrait
            ? "flex snap-x snap-mandatory overflow-x-auto pb-2"
            : "grid sm:grid-cols-2",
        )}
      >
        {items.map((item) => (
          <li
            key={item.id}
            className={cx(
              "min-w-0",
              portrait ? "w-[min(72vw,16rem)] shrink-0 snap-start" : "",
            )}
          >
            <PreviewCard item={item} portrait={portrait} onBookStyle={onBookStyle} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function PreviewCard({
  item,
  portrait,
  onBookStyle,
}: {
  item: VideoPreview;
  portrait: boolean;
  onBookStyle: (packageId: string) => void;
}) {
  const classified = classifyVideoUrl(item.video_url);
  const [failed, setFailed] = useState(false);
  const tags = caseStudyFromPreview(item);
  const showTags = hasCaseStudyTags(tags);
  const thumb = item.thumbnail_url || item.og_image_url || null;

  return (
    <article className="overflow-hidden rounded-2xl border border-white/12 bg-[#0D0D0D]/92 backdrop-blur-xl">
      <div className={cx("relative bg-black", portrait ? "aspect-[9/16]" : "aspect-video")}>
        {!failed && classified.kind === "youtube" && classified.embedUrl ? (
          <iframe
            title={item.og_title || item.title}
            src={classified.embedUrl}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            onError={() => setFailed(true)}
          />
        ) : !failed && classified.kind === "direct" ? (
          <video
            src={item.video_url}
            poster={thumb ?? undefined}
            controls
            playsInline
            className="h-full w-full object-contain"
            onError={() => setFailed(true)}
          />
        ) : thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt={item.og_title || item.title} className="h-full w-full object-cover" />
        ) : (
          <div className="grid h-full place-items-center bg-gradient-to-br from-[#E11D2E]/25 via-[#0D0D0D] to-black px-4 text-center">
            <div>
              <p className="text-sm font-semibold text-foreground">{item.title}</p>
              <a
                href={item.video_url}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex text-xs font-semibold text-[#E11D2E] hover:underline"
              >
                Open video
              </a>
            </div>
          </div>
        )}
        {failed && thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumb}
            alt={item.og_title || item.title}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : null}
      </div>
      <div className="space-y-2 p-3">
        <p className="text-[10px] font-semibold tracking-wide text-[#E11D2E] uppercase">
          {categoryLabel(item.category as VideoPreviewCategory)} · {item.aspect_ratio}
        </p>
        <h4 className="font-display text-base font-semibold text-foreground">{item.og_title || item.title}</h4>
        {item.og_description ? (
          <p className="text-xs leading-5 text-secondary">{item.og_description}</p>
        ) : null}
        {showTags ? (
          <dl className="grid grid-cols-2 gap-2 text-[11px]">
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
        <button
          type="button"
          className={primaryButton + " h-8 w-full px-3 text-xs"}
          onClick={() => onBookStyle(packageIdForCategory(item.category))}
        >
          Book This Style
        </button>
      </div>
    </article>
  );
}
