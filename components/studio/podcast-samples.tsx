"use client";

import { useRef, useState } from "react";
import { cx } from "@/lib/format";
import type { PodcastSample } from "@/lib/studio/config";

/** Compact Before/After player. Hidden until the owner adds a sample. */
export function PodcastSamples({ samples }: { samples: PodcastSample[] }) {
  const [index, setIndex] = useState(0);
  const [side, setSide] = useState<"before" | "after">("after");
  const audio = useRef<HTMLAudioElement | null>(null);
  const resume = useRef<{ time: number; play: boolean } | null>(null);
  const sample = samples[index] ?? samples[0];
  if (!sample) return null;
  const current = side === "after" ? (sample.afterUrl ? "after" : "before") : sample.beforeUrl ? "before" : "after";
  const src = current === "after" ? sample.afterUrl : sample.beforeUrl;

  function pick(next: "before" | "after") {
    if (next === current) return;
    const el = audio.current;
    resume.current = el ? { time: el.currentTime, play: !el.paused } : null;
    setSide(next);
  }

  return (
    <section aria-label="Podcast before and after" className="mt-4 flex max-w-3xl flex-wrap items-center gap-3 rounded-2xl border border-white/[0.1] bg-white/[0.03] p-3 backdrop-blur-xl">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-[#FF5C7C] uppercase">Before / After</p>
        {samples.length > 1 ? (
          <select aria-label="Sample" value={index} onChange={(e) => setIndex(Number(e.target.value))} className="mt-0.5 max-w-48 bg-transparent text-sm font-semibold text-white">
            {samples.map((s, i) => (
              <option key={s.id} value={i} className="bg-black">{s.title || `Sample ${i + 1}`}</option>
            ))}
          </select>
        ) : (
          <p className="truncate text-sm font-semibold text-white">{sample.title || "Hear the difference"}</p>
        )}
      </div>
      <div className="inline-flex rounded-full border border-white/15 bg-black/30 p-0.5" role="group" aria-label="Compare audio">
        {(["before", "after"] as const).map((s) =>
          (s === "before" ? sample.beforeUrl : sample.afterUrl) ? (
            <button key={s} type="button" aria-pressed={current === s} onClick={() => pick(s)} className={cx("min-h-9 rounded-full px-4 text-xs font-semibold capitalize", current === s ? "bg-[#E11D2E] text-white" : "text-[#CBD5E1]")}>
              {s}
            </button>
          ) : null,
        )}
      </div>
      <audio
        ref={audio}
        src={src}
        controls
        preload="metadata"
        className="h-10 min-w-0 flex-1 basis-56"
        onLoadedMetadata={(e) => {
          const r = resume.current;
          resume.current = null;
          if (!r) return;
          e.currentTarget.currentTime = Math.min(r.time, e.currentTarget.duration || r.time);
          if (r.play) void e.currentTarget.play().catch(() => undefined);
        }}
      />
    </section>
  );
}
