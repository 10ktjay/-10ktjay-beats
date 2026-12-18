"use client";

import { useEffect, useRef, useState } from "react";
import { AUDIO_EVENT, claimAudio, type AudioSource } from "@/lib/audio-bus";
import { clock, cx } from "@/lib/format";
import { playButton } from "@/components/ui";

const SOURCES = {
  raw: "/audio/raw-mix.wav",
  master: "/audio/mastered-mix.wav",
} as const;

type Version = keyof typeof SOURCES;

export function ABPlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pendingTime = useRef(0);
  const playingRef = useRef(false);
  const [version, setVersion] = useState<Version>("raw");
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const src = SOURCES[version];
    const restore = pendingTime.current;
    const shouldPlay = playingRef.current;
    const onReady = () => {
      const max = Number.isFinite(audio.duration) ? Math.max(0, audio.duration - 0.05) : restore;
      audio.currentTime = Math.min(restore, max);
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      if (shouldPlay) {
        claimAudio("ab");
        void audio.play().catch(() => setPlaying(false));
      }
    };
    audio.addEventListener("loadedmetadata", onReady, { once: true });
    audio.src = src;
    return () => audio.removeEventListener("loadedmetadata", onReady);
  }, [version]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const sync = () => {
      setTime(audio.currentTime || 0);
      if (Number.isFinite(audio.duration)) setDuration(audio.duration);
    };
    const onEnded = () => setPlaying(false);
    audio.addEventListener("timeupdate", sync);
    audio.addEventListener("seeked", sync);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("timeupdate", sync);
      audio.removeEventListener("seeked", sync);
      audio.removeEventListener("ended", onEnded);
    };
  }, []);

  useEffect(() => {
    const onClaim = (event: Event) => {
      const source = (event as CustomEvent<AudioSource>).detail;
      if (source === "ab") return;
      audioRef.current?.pause();
      setPlaying(false);
    };
    window.addEventListener(AUDIO_EVENT, onClaim);
    return () => window.removeEventListener(AUDIO_EVENT, onClaim);
  }, []);

  function switchVersion(next: Version) {
    if (next === version) return;
    pendingTime.current = audioRef.current?.currentTime ?? time;
    setVersion(next);
  }

  function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      claimAudio("ab");
      void audio.play().catch(() => setPlaying(false));
      setPlaying(true);
    } else {
      audio.pause();
      setPlaying(false);
    }
  }

  return (
    <div className="border border-line bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted uppercase">
            A/B Monitor
            {playing ? (
              <span className="inline-flex items-center gap-1.5 text-[10px] tracking-wide text-studio normal-case">
                <span className="status-live-dot" aria-hidden="true" />
                Live
              </span>
            ) : null}
          </p>
          <h2 className="mt-1 font-display text-xl font-semibold text-foreground">Raw vs Mixed & Mastered</h2>
        </div>
        <div className="flex border border-line bg-background p-0.5" role="group" aria-label="Mix version">
          <VersionButton active={version === "raw"} onClick={() => switchVersion("raw")}>
            Raw
          </VersionButton>
          <VersionButton active={version === "master"} onClick={() => switchVersion("master")}>
            Mixed & Mastered
          </VersionButton>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-3 border border-line bg-background px-3 py-3">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause comparison" : "Play comparison"}
          className={cx(playButton, "h-10 w-10 shrink-0")}
        >
          {playing ? "II" : "▶"}
        </button>
        <div className="min-w-0 flex-1">
          <input
            type="range"
            min={0}
            max={duration || 18}
            step={0.01}
            value={Math.min(time, duration || 18)}
            aria-label="Comparison position"
            onChange={(event) => {
              const next = Number(event.target.value);
              pendingTime.current = next;
              if (audioRef.current) audioRef.current.currentTime = next;
              setTime(next);
            }}
            className="h-1 w-full cursor-pointer accent-studio"
          />
          <div className="mt-1 flex justify-between text-[11px] tabular-nums text-muted">
            <span>{clock(time)}</span>
            <span>{version === "raw" ? "Raw" : "Mixed & Mastered"}</span>
            <span>{clock(duration || 18)}</span>
          </div>
        </div>
      </div>
      <audio ref={audioRef} preload="metadata" className="pointer-events-none absolute h-px w-px opacity-0" />
    </div>
  );
}

function VersionButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        "rounded-md px-3 py-1.5 text-xs font-semibold transition sm:text-sm",
        active ? "bg-studio text-white" : "text-secondary hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
