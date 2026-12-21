"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cx } from "@/lib/format";
import { loadWaveformPeaks, seededPeaks } from "@/lib/waveform-peaks";

function padClock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const remain = whole % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remain).padStart(2, "0")}`;
}

type WaveformScrubberProps = {
  trackId: string;
  src?: string | null;
  time: number;
  duration: number;
  onSeek: (next: number) => void;
  className?: string;
  bars?: number;
  /** Match former ScrubBar tall slot (h-3) with studio crimson bars. */
  tall?: boolean;
  compact?: boolean;
};

export function WaveformScrubber({
  trackId,
  src,
  time,
  duration,
  onSeek,
  className,
  bars = 64,
  tall,
  compact,
}: WaveformScrubberProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [peaks, setPeaks] = useState(() => seededPeaks(trackId, bars));
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);

  useEffect(() => {
    setPeaks(seededPeaks(trackId, bars));
    if (!src) return;
    const controller = new AbortController();
    void loadWaveformPeaks({ trackId, src, bars, signal: controller.signal }).then((next) => {
      if (!controller.signal.aborted) setPeaks(next);
    });
    return () => controller.abort();
  }, [trackId, src, bars]);

  const progress = duration > 0 ? Math.min(1, Math.max(0, time / duration)) : 0;
  const hoverTime = hoverRatio != null && duration > 0 ? hoverRatio * duration : null;

  function ratioFromClientX(clientX: number) {
    const el = rootRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  }

  function seekRatio(ratio: number) {
    if (!(duration > 0)) return;
    onSeek(Math.min(Math.max(0, ratio * duration), Math.max(0, duration - 0.05)));
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    draggingRef.current = true;
    const ratio = ratioFromClientX(event.clientX);
    setHoverRatio(ratio);
    seekRatio(ratio);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const ratio = ratioFromClientX(event.clientX);
    setHoverRatio(ratio);
    if (draggingRef.current) seekRatio(ratio);
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    draggingRef.current = false;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!(duration > 0)) return;
    const step = event.shiftKey ? 5 : 1;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      onSeek(Math.min(duration - 0.05, time + step));
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      onSeek(Math.max(0, time - step));
    } else if (event.key === "Home") {
      event.preventDefault();
      onSeek(0);
    } else if (event.key === "End") {
      event.preventDefault();
      onSeek(Math.max(0, duration - 0.05));
    }
  }

  // tall = dock ScrubBar slot; compact = accent/glass catalog row; default = full player.
  const heightClass = tall ? "h-3" : compact ? "h-8" : "h-12";
  const barScale = tall ? 55 : compact ? 70 : 82;
  const barFloor = tall ? 35 : 18;
  const accentGlass = Boolean(compact) && !tall;

  return (
    <div className={cx("relative", className)}>
      <div
        ref={rootRef}
        role="slider"
        tabIndex={0}
        aria-label="Waveform scrubber"
        aria-valuemin={0}
        aria-valuemax={Math.max(0, Math.floor(duration))}
        aria-valuenow={Math.max(0, Math.floor(time))}
        aria-valuetext={padClock(time)}
        className={cx(
          "relative flex w-full cursor-pointer touch-none gap-px overflow-hidden outline-none focus-visible:ring-2",
          accentGlass
            ? "items-end rounded-md focus-visible:ring-[#E11D2E]/55"
            : "items-center rounded-full focus-visible:ring-[#e11d48]/55",
          heightClass,
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => {
          if (!draggingRef.current) setHoverRatio(null);
        }}
        onKeyDown={onKeyDown}
      >
        {peaks.map((peak, index) => {
          const ratio = peaks.length > 1 ? index / (peaks.length - 1) : 0;
          const active = ratio <= progress;
          const height = `${Math.round(barFloor + peak * barScale)}%`;
          return (
            <span
              key={`${trackId}-${index}`}
              className={cx(
                "min-w-0 flex-1 rounded-[1px] transition-colors duration-75",
                accentGlass
                  ? active
                    ? "bg-[#E11D2E]"
                    : "bg-white/18"
                  : active
                    ? "bg-studio"
                    : "bg-[#262626]",
              )}
              style={{ height }}
            />
          );
        })}
        {accentGlass ? (
          <span
            className="pointer-events-none absolute inset-y-0 w-px bg-white/80"
            style={{ left: `${progress * 100}%` }}
            aria-hidden
          />
        ) : (
          <span
            className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow"
            style={{ left: `${progress * 100}%` }}
            aria-hidden
          />
        )}
      </div>
      {hoverTime != null ? (
        <span
          className={cx(
            "pointer-events-none absolute -top-6 z-10 -translate-x-1/2 rounded-md border border-white/15 px-1.5 py-0.5 text-[10px] tabular-nums text-white shadow-lg",
            accentGlass ? "bg-[#0D0D0D]/95" : "bg-black/90",
          )}
          style={{ left: `${(hoverRatio ?? 0) * 100}%` }}
        >
          {padClock(hoverTime)}
        </span>
      ) : null}
    </div>
  );
}
