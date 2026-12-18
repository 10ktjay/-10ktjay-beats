"use client";

import { useEffect, useState } from "react";
import { BEATS, SECTIONS } from "@/lib/catalog";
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
    playTrack,
    openLicense,
    audioRef,
  } = useStudio();
  const [timeState, setTimeState] = useState({ id: "", time: 0 });
  const [duration, setDuration] = useState(0);
  const time = timeState.id === (track?.id ?? "") ? timeState.time : 0;
  const progress = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;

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

  function skip(delta: number) {
    if (!track) return;
    const index = BEATS.findIndex((beat) => beat.id === track.id);
    if (index < 0) return;
    const next = BEATS[(index + delta + BEATS.length) % BEATS.length];
    playTrack(next);
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 h-[72px] border-t border-line bg-panel">
      <div className="absolute inset-x-0 top-0 h-0.5 bg-line-soft">
        <div className="h-full bg-studio transition-[width] duration-100" style={{ width: `${progress}%` }} />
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
          className="absolute inset-0 h-2 w-full cursor-pointer opacity-0 disabled:cursor-default"
        />
      </div>

      <div className="mx-auto flex h-full max-w-7xl items-center gap-3 px-4 pt-1">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {track ? (
            <CoverArt title={track.title} gradient={track.gradient} className="h-11 w-11 shrink-0 rounded-md" />
          ) : (
            <div className="h-11 w-11 shrink-0 rounded-md border border-line bg-background" />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{track ? track.title : "Nothing queued"}</p>
            <p className="truncate text-xs text-muted">
              {track ? `${track.bpm} BPM · ${track.key}` : "Play a beat to start"}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-[1.4] flex-col items-center gap-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="grid h-8 w-8 place-items-center text-secondary transition hover:text-foreground disabled:opacity-40"
              onClick={() => skip(-1)}
              disabled={!track}
              aria-label="Previous beat"
            >
              <SkipIcon flip />
            </button>
            <button
              type="button"
              className={cx(playButton, "h-9 w-9")}
              onClick={togglePlay}
              disabled={!track}
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? <PauseIcon /> : <PlayIcon />}
            </button>
            <button
              type="button"
              className="grid h-8 w-8 place-items-center text-secondary transition hover:text-foreground disabled:opacity-40"
              onClick={() => skip(1)}
              disabled={!track}
              aria-label="Next beat"
            >
              <SkipIcon />
            </button>
          </div>
          <div className="flex items-center gap-3">
            {SECTIONS.map((section) => (
              <button
                key={section.id}
                type="button"
                disabled={!track}
                aria-pressed={loop?.id === section.id}
                onClick={() => loopSection(section)}
                className={cx(
                  "text-xs font-semibold transition disabled:opacity-40",
                  loop?.id === section.id ? "text-gold" : "text-muted hover:text-secondary",
                )}
              >
                {section.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-1 items-center justify-end gap-3">
          <span className="hidden text-[11px] tabular-nums text-muted sm:inline">{clock(time)}</span>
          <label className="hidden items-center gap-2 text-xs text-muted sm:flex">
            <span className="sr-only">Volume</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              aria-label="Volume"
              onChange={(event) => setVolume(Number(event.target.value))}
              className="h-1 w-20 cursor-pointer accent-gold"
            />
          </label>
          <button
            type="button"
            className={cx(primaryButton, "h-9 px-3")}
            disabled={!track}
            onClick={() => track && openLicense(track)}
          >
            Buy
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

function SkipIcon({ flip }: { flip?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={cx("h-4 w-4", flip && "rotate-180")} aria-hidden="true">
      <path fill="currentColor" d="M6 6h2v12H6zm3.5 6 8.5-6v12l-8.5-6z" />
    </svg>
  );
}
