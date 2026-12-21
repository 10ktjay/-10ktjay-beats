"use client";

import { useEffect, useState } from "react";
import {
  PREVIEW_CLIP_SECONDS,
  clampClipStart,
  findHottest45sStart,
  parsePreviewMode,
  type PreviewMode,
} from "@/lib/previewClip";
import { cx } from "@/lib/format";

export type PreviewClipValue = {
  mode: PreviewMode;
  startSec: number;
  durationSec: number | null;
};

type PreviewClipControlsProps = {
  value: PreviewClipValue;
  onChange: (next: PreviewClipValue) => void;
  /** Audio URL used for auto-pick RMS analysis (preview preferred). */
  audioUrl?: string | null;
  className?: string;
  disabled?: boolean;
};

export function PreviewClipControls({
  value,
  onChange,
  audioUrl,
  className,
  disabled,
}: PreviewClipControlsProps) {
  const [autoPending, setAutoPending] = useState(false);
  const [autoError, setAutoError] = useState("");
  const [probe, setProbe] = useState<{ url: string; durationSec: number } | null>(null);
  const probedDuration =
    probe && probe.url === (audioUrl ?? "") && probe.durationSec > 0 ? probe.durationSec : null;
  const duration =
    value.durationSec != null && value.durationSec > 0
      ? value.durationSec
      : probedDuration != null
        ? probedDuration
        : 0;
  const maxStart = Math.max(0, duration - PREVIEW_CLIP_SECONDS);
  const start = clampClipStart(value.startSec, duration || value.startSec + PREVIEW_CLIP_SECONDS);

  useEffect(() => {
    if (!audioUrl) return;
    if (value.durationSec != null && value.durationSec > 0) return;
    let active = true;
    const audio = new Audio();
    audio.preload = "metadata";
    audio.crossOrigin = "anonymous";
    const onMeta = () => {
      if (!active) return;
      const d = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0;
      if (d <= 0) return;
      setProbe({ url: audioUrl, durationSec: d });
      onChange({
        mode: value.mode,
        startSec: clampClipStart(value.startSec, d),
        durationSec: d,
      });
    };
    audio.addEventListener("loadedmetadata", onMeta);
    audio.src = audioUrl;
    return () => {
      active = false;
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeAttribute("src");
    };
    // Probe metadata only when the audio URL (or missing duration) changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- avoid onChange identity loops
  }, [audioUrl, value.durationSec]);

  function setMode(mode: PreviewMode) {
    setAutoError("");
    if (mode === "first45") {
      onChange({ ...value, mode, startSec: 0 });
      return;
    }
    onChange({
      ...value,
      mode,
      startSec: clampClipStart(value.startSec, duration),
    });
  }

  function setStart(next: number) {
    setAutoError("");
    onChange({
      ...value,
      mode: value.mode === "first45" ? "manual" : value.mode,
      startSec: clampClipStart(next, duration || next + PREVIEW_CLIP_SECONDS),
    });
  }

  async function runAutoPick() {
    if (!audioUrl || disabled) return;
    setAutoPending(true);
    setAutoError("");
    try {
      const hottest = await findHottest45sStart(audioUrl);
      onChange({
        ...value,
        mode: "auto",
        startSec: clampClipStart(hottest, duration || hottest + PREVIEW_CLIP_SECONDS),
      });
      if (hottest === 0 && duration > PREVIEW_CLIP_SECONDS) {
        setAutoError("Auto-pick fell back to 0s (CORS/decode). Try Manual.");
      }
    } catch {
      onChange({ ...value, mode: "auto", startSec: 0 });
      setAutoError("Auto-pick failed — using 0s.");
    } finally {
      setAutoPending(false);
    }
  }

  const modes: { id: PreviewMode; label: string }[] = [
    { id: "first45", label: "First 45s" },
    { id: "manual", label: "Manual" },
    { id: "auto", label: "Auto-pick" },
  ];

  return (
    <div className={cx("space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-3", className)}>
      <div>
        <p className="text-xs font-semibold tracking-wide text-gold uppercase">45s preview window</p>
        <p className="mt-1 text-[11px] leading-5 text-muted">
          Unpaid storefront listeners hear {PREVIEW_CLIP_SECONDS}s from the start you pick. Full masters stay
          checkout-gated.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {modes.map((mode) => (
          <button
            key={mode.id}
            type="button"
            disabled={disabled || (mode.id === "auto" && autoPending)}
            aria-pressed={value.mode === mode.id}
            onClick={() => {
              if (mode.id === "auto") {
                void runAutoPick();
                return;
              }
              setMode(mode.id);
            }}
            className={cx(
              "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
              value.mode === mode.id
                ? "border-[#E11D2E]/70 bg-[#E11D2E]/15 text-[#E11D2E]"
                : "border-line bg-[#111114] text-secondary hover:text-foreground",
              (disabled || (mode.id === "auto" && autoPending)) && "opacity-60",
            )}
          >
            {mode.id === "auto" && autoPending ? "Analyzing…" : mode.label}
          </button>
        ))}
      </div>

      {value.mode === "manual" || value.mode === "auto" ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-secondary">
            <label htmlFor="preview-clip-start" className="font-semibold">
              Start at {formatClock(start)}
            </label>
            <span className="tabular-nums text-muted">
              → {formatClock(start + PREVIEW_CLIP_SECONDS)}
              {duration > 0 ? ` / ${formatClock(duration)}` : ""}
            </span>
          </div>
          <input
            id="preview-clip-start"
            type="range"
            min={0}
            max={Math.max(0, maxStart)}
            step={1}
            value={Math.min(start, maxStart)}
            disabled={disabled || duration <= 0}
            onChange={(event) => setStart(Number(event.target.value))}
            className="h-1.5 w-full cursor-pointer accent-[#E11D2E]"
          />
          {duration <= 0 ? (
            <p className="text-[11px] text-muted">Load preview audio to unlock the slider range.</p>
          ) : null}
        </div>
      ) : (
        <p className="text-[11px] text-secondary">
          Window: 00:00 → {formatClock(PREVIEW_CLIP_SECONDS)}
        </p>
      )}

      {autoError ? <p className="text-[11px] text-[#E11D2E]">{autoError}</p> : null}
    </div>
  );
}

export function previewClipFromMeta(meta: Record<string, unknown> | null | undefined): PreviewClipValue {
  const mode = parsePreviewMode(meta?.preview_mode ?? meta?.previewMode);
  const startRaw = Number(meta?.preview_start_sec ?? meta?.previewStartSec ?? 0);
  const durationRaw = Number(meta?.duration_sec ?? meta?.durationSec);
  return {
    mode,
    startSec: Number.isFinite(startRaw) ? Math.max(0, Math.trunc(startRaw)) : 0,
    durationSec: Number.isFinite(durationRaw) && durationRaw > 0 ? Math.round(durationRaw) : null,
  };
}

function formatClock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const remain = whole % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remain).padStart(2, "0")}`;
}
