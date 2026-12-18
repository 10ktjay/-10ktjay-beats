"use client";

import { useEffect, useState } from "react";
import { SECTIONS } from "@/lib/catalog";
import { clock, cx } from "@/lib/format";
import { CoverArt } from "@/components/cover-art";
import { useStudio } from "@/components/studio-provider";
import { playButton, primaryButton } from "@/components/ui";

export function AudioDock() {
  const {
    track,
    playing,
    volume,
    loop,
    togglePlay,
    setVolume,
    seek,
    loopSection,
    clearLoop,
    openLicense,
    audioRef,
  } = useStudio();
  const [timeState, setTimeState] = useState({ id: "", time: 0 });
  const [duration, setDuration] = useState(0);
  const time = timeState.id === (track?.id ?? "") ? timeState.time : 0;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const trackId = track?.id ?? "";
    const sync = () => {
      setTimeState({ id: trackId, time: audio.currentTime || 0 });
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    };
    audio.addEventListener("timeupdate", sync);
    audio.addEventListener("loadedmetadata", sync);
    audio.addEventListener("seeked", sync);
    return () => {
      audio.removeEventListener("timeupdate", sync);
      audio.removeEventListener("loadedmetadata", sync);
      audio.removeEventListener("seeked", sync);
    };
  }, [audioRef, track]);

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-background/90 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 md:flex-row md:items-center">
        <div className="flex min-w-0 items-center gap-3 md:w-64">
          {track ? (
            <CoverArt title={track.title} gradient={track.gradient} className="h-12 w-12 shrink-0 rounded-lg" />
          ) : (
            <div className="h-12 w-12 shrink-0 rounded-lg border border-dashed border-white/15 bg-white/[0.04]" />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{track ? track.title : "Nothing queued"}</p>
            <p className="truncate text-xs text-muted">
              {track ? `${track.bpm} BPM · ${track.key} · ${track.genre}` : "Play a beat to start the deck"}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={cx(playButton, "h-9 w-9")}
              onClick={togglePlay}
              disabled={!track}
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? <PauseIcon /> : <PlayIcon />}
            </button>
            {SECTIONS.map((section) => (
              <button
                key={section.id}
                type="button"
                disabled={!track}
                aria-pressed={loop?.id === section.id}
                onClick={() => loopSection(section)}
                className={cx(
                  "rounded-full px-3 py-1 text-xs font-semibold transition-all duration-200 active:scale-[0.98] disabled:opacity-40",
                  loop?.id === section.id
                    ? "border border-accent bg-accent text-ink"
                    : "border border-white/[0.08] bg-white/[0.04] text-white/50 hover:border-white/25 hover:text-foreground",
                )}
              >
                {section.label}
              </button>
            ))}
            {loop ? (
              <button type="button" onClick={clearLoop} className="text-xs text-muted transition hover:text-foreground">
                Clear loop
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <span className="w-9 text-[11px] tabular-nums text-muted">{clock(time)}</span>
            <input
              type="range"
              min={0}
              max={duration || 12}
              step={0.01}
              value={Math.min(time, duration || 12)}
              disabled={!track}
              aria-label="Playback position"
              onChange={(event) => {
                const next = Number(event.target.value);
                seek(next);
                setTimeState({ id: track?.id ?? "", time: next });
              }}
              className="h-1 w-full cursor-pointer accent-studio disabled:opacity-40"
            />
            <span className="w-9 text-right text-[11px] tabular-nums text-muted">{clock(duration || 12)}</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 md:justify-end">
          <label className="flex items-center gap-2 text-xs text-muted">
            <span className="sr-only">Volume</span>
            <VolumeIcon />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              aria-label="Volume"
              onChange={(event) => setVolume(Number(event.target.value))}
              className="h-1 w-20 cursor-pointer accent-accent"
            />
          </label>
          <button
            type="button"
            className={cx(primaryButton, "px-3 py-2")}
            disabled={!track}
            onClick={() => track && openLicense(track)}
          >
            Add to Cart
          </button>
        </div>
      </div>
    </div>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4" aria-hidden="true">
      <path fill="currentColor" d="M8 5.5v13l11-6.5-11-6.5z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path fill="currentColor" d="M7 5h3.2v14H7zm6.8 0H17v14h-3.2z" />
    </svg>
  );
}

function VolumeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path fill="currentColor" d="M4 9h3.2L12 5.2v13.6L7.2 15H4zm11.2 3a3.2 3.2 0 0 0-1.7-2.8v5.6A3.2 3.2 0 0 0 15.2 12z" />
    </svg>
  );
}
