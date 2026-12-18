"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BEATS, SECTIONS } from "@/lib/catalog";
import { clock, cx } from "@/lib/format";
import { CoverArt } from "@/components/cover-art";
import { useStudio } from "@/components/studio-provider";

type EqPreset = "flat" | "club" | "vocal";

const EQ_GAINS: Record<EqPreset, { low: number; mid: number; high: number }> = {
  flat: { low: 0, mid: 0, high: 0 },
  club: { low: 5.5, mid: -1.5, high: 3 },
  vocal: { low: -4, mid: 4.5, high: 1.5 },
};

const FAVORITES_KEY = "10k-walkman-favorites";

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
    playTrack,
    openLicense,
    audioRef,
  } = useStudio();

  const [timeState, setTimeState] = useState({ id: "", time: 0 });
  const [duration, setDuration] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [repeatTrack, setRepeatTrack] = useState(false);
  const [eqPreset, setEqPreset] = useState<EqPreset>("flat");
  const panelRef = useRef<HTMLDivElement | null>(null);
  const graphRef = useRef<{
    ctx: AudioContext;
    source: MediaElementAudioSourceNode;
    low: BiquadFilterNode;
    mid: BiquadFilterNode;
    high: BiquadFilterNode;
  } | null>(null);

  const time = timeState.id === (track?.id ?? "") ? timeState.time : 0;
  const progress = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;
  const queueIndex = track ? BEATS.findIndex((beat) => beat.id === track.id) : -1;
  const queueLabel = queueIndex >= 0 ? `${queueIndex + 1}/${BEATS.length}` : `0/${BEATS.length}`;
  const queuePad =
    queueIndex >= 0
      ? `${String(queueIndex + 1).padStart(2, "0")} / ${String(BEATS.length).padStart(2, "0")}`
      : `00 / ${String(BEATS.length).padStart(2, "0")}`;
  const favorited = track ? favorites.includes(track.id) : false;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FAVORITES_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) setFavorites(parsed.filter((id): id is string => typeof id === "string"));
    } catch {
      /* ignore */
    }
  }, []);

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

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.loop = repeatTrack && !loop;
  }, [audioRef, repeatTrack, loop]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || graphRef.current) return;

    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const source = ctx.createMediaElementSource(audio);
      const low = ctx.createBiquadFilter();
      low.type = "lowshelf";
      low.frequency.value = 120;
      const mid = ctx.createBiquadFilter();
      mid.type = "peaking";
      mid.frequency.value = 1400;
      mid.Q.value = 1;
      const high = ctx.createBiquadFilter();
      high.type = "highshelf";
      high.frequency.value = 6500;
      source.connect(low);
      low.connect(mid);
      mid.connect(high);
      high.connect(ctx.destination);
      graphRef.current = { ctx, source, low, mid, high };
    } catch {
      /* MediaElementSource already claimed or unsupported */
    }
  }, [audioRef]);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    const gains = EQ_GAINS[eqPreset];
    graph.low.gain.value = gains.low;
    graph.mid.gain.value = gains.mid;
    graph.high.gain.value = gains.high;
  }, [eqPreset]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph || !playing) return;
    if (graph.ctx.state === "suspended") void graph.ctx.resume();
  }, [playing]);

  function skip(delta: number) {
    if (!track) return;
    const index = BEATS.findIndex((beat) => beat.id === track.id);
    if (index < 0) return;
    playTrack(BEATS[(index + delta + BEATS.length) % BEATS.length]);
  }

  function toggleFavorite() {
    if (!track) return;
    setFavorites((prev) => {
      const next = prev.includes(track.id) ? prev.filter((id) => id !== track.id) : [...prev, track.id];
      try {
        window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  function toggleSectionLoop() {
    if (!track) return;
    if (loop) {
      clearLoop();
      return;
    }
    const active =
      SECTIONS.find((section) => time >= section.start && time < section.end) ?? SECTIONS[0];
    loopSection(active);
  }

  function onSeek(next: number) {
    seek(next);
    setTimeState({ id: track?.id ?? "", time: next });
  }

  return (
    <>
      {expanded ? (
        <button
          type="button"
          className="fixed inset-0 z-[45] cursor-default bg-black/70 backdrop-blur-[2px]"
          aria-label="Collapse Walkman deck"
          onClick={() => setExpanded(false)}
        />
      ) : null}

      {expanded ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[92px] z-[50] flex justify-center px-3 sm:bottom-[100px] sm:px-4">
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Walkman deck"
            className="pointer-events-auto w-full max-w-md overflow-hidden rounded-[1.75rem] border-2 border-[#D4AF37] bg-[#09090B] shadow-[0_0_0_1px_rgba(212,175,55,0.35),0_24px_80px_rgba(0,0,0,0.75),0_0_40px_rgba(212,175,55,0.18)]"
          >
            <div className="flex items-center justify-between border-b border-[#262626] px-4 py-2.5 text-[11px] tracking-wide text-secondary">
              <span className="font-semibold text-gold">10K OS</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="rounded-full border border-gold/50 px-2 py-0.5 text-[10px] font-semibold text-gold">
                  WAV 24-BIT / 96kHz
                </span>
                <span className="rounded-full border border-gold/40 px-1.5 py-0.5 text-[9px] font-bold text-gold">HR</span>
              </span>
              <button
                type="button"
                className="text-secondary transition hover:text-foreground"
                onClick={() => setExpanded(false)}
              >
                Dock
              </button>
            </div>

            <div className="relative px-6 pt-5 pb-2">
              <div
                className="pointer-events-none absolute inset-x-8 top-8 h-44 rounded-full opacity-60 blur-3xl"
                style={{
                  background: track
                    ? "radial-gradient(circle, rgba(212,175,55,0.45) 0%, rgba(220,38,38,0.12) 45%, transparent 70%)"
                    : "radial-gradient(circle, rgba(212,175,55,0.2), transparent 70%)",
                }}
              />
              <div className="relative mx-auto aspect-square w-[72%] max-w-[240px] overflow-hidden rounded-2xl border border-[#262626] shadow-2xl">
                {track ? (
                  <CoverArt title={track.title} gradient={track.gradient} className="h-full w-full" />
                ) : (
                  <div className="grid h-full place-items-center bg-[#111114] text-sm text-muted">No track</div>
                )}
              </div>
            </div>

            <div className="px-6 pt-3 text-center">
              <p className="truncate font-display text-2xl font-semibold text-foreground">
                {track?.title ?? "Nothing queued"}
              </p>
              <p className="mt-1 text-sm text-secondary">
                {track ? `${track.bpm} BPM · ${track.key} · Premium ready` : "Play a beat from the catalog"}
              </p>
              <div className="mt-2 flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={!track}
                  aria-pressed={favorited}
                  aria-label={favorited ? "Remove favorite" : "Favorite"}
                  onClick={toggleFavorite}
                  className={cx("text-lg transition disabled:opacity-40", favorited ? "text-gold" : "text-muted hover:text-gold")}
                >
                  {favorited ? "★" : "☆"}
                </button>
                <span className="text-xs tabular-nums text-muted">{queuePad}</span>
              </div>
            </div>

            <div className="px-6 pt-4">
              <div className="mb-1 flex items-center justify-between text-[11px] tabular-nums text-muted">
                <span>{padClock(time)}</span>
                <span>{padClock(duration)}</span>
              </div>
              <ScrubBar
                time={time}
                duration={duration}
                progress={progress}
                disabled={!track}
                onSeek={onSeek}
                tall
              />
            </div>

            <div className="flex items-center justify-center gap-4 px-6 py-5">
              <TransportIconButton
                label={repeatTrack ? "Disable repeat" : "Repeat track"}
                pressed={repeatTrack}
                disabled={!track}
                onClick={() => setRepeatTrack((on) => !on)}
              >
                <RepeatIcon />
              </TransportIconButton>
              <TransportIconButton label="Previous" disabled={!track} onClick={() => skip(-1)}>
                <SkipIcon flip />
              </TransportIconButton>
              <button
                type="button"
                className="grid h-14 w-14 place-items-center rounded-full border border-[#D4AF37]/60 bg-studio text-white shadow-[0_0_24px_rgba(220,38,38,0.35)] transition hover:brightness-110 disabled:opacity-40"
                onClick={togglePlay}
                disabled={!track}
                aria-label={playing ? "Pause" : "Play"}
              >
                {playing ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
              </button>
              <TransportIconButton label="Next" disabled={!track} onClick={() => skip(1)}>
                <SkipIcon />
              </TransportIconButton>
              <TransportIconButton
                label={loop ? "Clear section loop" : "Loop section"}
                pressed={Boolean(loop)}
                disabled={!track}
                onClick={toggleSectionLoop}
              >
                <SectionLoopIcon />
              </TransportIconButton>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 px-6 pb-2">
              {SECTIONS.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  disabled={!track}
                  aria-pressed={loop?.id === section.id}
                  onClick={() => loopSection(section)}
                  className={cx(
                    "rounded-full border px-3 py-1 text-xs font-semibold transition disabled:opacity-40",
                    loop?.id === section.id
                      ? "border-gold bg-gold text-ink"
                      : "border-line bg-[#111114] text-secondary hover:text-foreground",
                  )}
                >
                  {section.label}
                </button>
              ))}
            </div>

            <div className="border-t border-[#262626] px-6 py-4">
              <p className="mb-2 text-center text-[10px] font-semibold tracking-[0.18em] text-muted uppercase">
                EQ / A-B Preset
              </p>
              <div className="flex gap-2">
                {(
                  [
                    { id: "flat", label: "Flat" },
                    { id: "club", label: "Club" },
                    { id: "vocal", label: "Vocal Ref" },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setEqPreset(preset.id)}
                    className={cx(
                      "flex-1 rounded-full border px-2 py-2 text-xs font-semibold transition",
                      eqPreset === preset.id
                        ? "border-gold bg-gold text-ink"
                        : "border-line bg-[#111114] text-secondary hover:text-foreground",
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="mt-3 w-full rounded-full bg-[#D4AF37] py-2.5 text-sm font-semibold text-ink transition hover:brightness-110 disabled:opacity-40"
                disabled={!track}
                onClick={() => track && openLicense(track)}
              >
                Buy license
              </button>
              <button
                type="button"
                className="mt-2 w-full py-1.5 text-xs font-semibold text-muted hover:text-foreground"
                onClick={() => setExpanded(false)}
              >
                Minimize
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-[#D4AF37] bg-[#09090B] shadow-[0_-8px_32px_rgba(0,0,0,0.55),0_0_24px_rgba(212,175,55,0.12)]">
        <div className="mx-auto max-w-7xl px-3 py-2 sm:px-4">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-4">
            <div className="flex min-w-0 items-center gap-3 lg:w-[26%]">
              {track ? (
                <CoverArt title={track.title} gradient={track.gradient} className="h-12 w-12 shrink-0 rounded-lg border border-[#262626]" />
              ) : (
                <div className="h-12 w-12 shrink-0 rounded-lg border border-[#262626] bg-[#111114]" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">{track ? track.title : "Nothing queued"}</p>
                <p className="truncate text-[11px] text-muted">
                  {track ? `10K · ${track.bpm} BPM · ${track.key}` : "Play a beat to start"}
                </p>
                <span className="mt-0.5 inline-flex items-center gap-1 rounded-full border border-gold/40 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-gold uppercase">
                  WAV 24-BIT
                  <span className="text-muted">·</span>
                  96kHz
                </span>
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-center gap-1.5 sm:gap-2">
                <DockIconButton label="Previous" disabled={!track} onClick={() => skip(-1)}>
                  <SkipIcon flip />
                </DockIconButton>
                <button
                  type="button"
                  className="grid h-10 w-10 place-items-center rounded-full bg-studio text-white transition hover:brightness-110 disabled:opacity-40"
                  onClick={togglePlay}
                  disabled={!track}
                  aria-label={playing ? "Pause" : "Play"}
                >
                  {playing ? <PauseIcon /> : <PlayIcon />}
                </button>
                <DockIconButton label="Next" disabled={!track} onClick={() => skip(1)}>
                  <SkipIcon />
                </DockIconButton>
                <DockIconButton
                  label={loop ? "Clear section loop" : "Loop section"}
                  pressed={Boolean(loop)}
                  disabled={!track}
                  onClick={toggleSectionLoop}
                >
                  <SectionLoopIcon />
                </DockIconButton>
                <DockIconButton
                  label={repeatTrack ? "Disable repeat" : "Repeat track"}
                  pressed={repeatTrack}
                  disabled={!track}
                  onClick={() => setRepeatTrack((on) => !on)}
                >
                  <RepeatIcon />
                </DockIconButton>
              </div>
              <div className="mt-1.5 px-1">
                <ScrubBar time={time} duration={duration} progress={progress} disabled={!track} onSeek={onSeek} />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
                {SECTIONS.map((section) => (
                  <button
                    key={section.id}
                    type="button"
                    disabled={!track}
                    aria-pressed={loop?.id === section.id}
                    onClick={() => loopSection(section)}
                    className={cx(
                      "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition disabled:opacity-40",
                      loop?.id === section.id
                        ? "border-gold bg-gold text-ink"
                        : "border-line bg-[#111114] text-muted hover:text-foreground",
                    )}
                  >
                    {section.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-between gap-2 lg:w-[30%] lg:justify-end">
              <span className="hidden text-xs tabular-nums text-muted sm:inline">{queueLabel}</span>
              <button
                type="button"
                disabled={!track}
                aria-pressed={favorited}
                aria-label={favorited ? "Remove favorite" : "Favorite"}
                onClick={toggleFavorite}
                className={cx(
                  "grid h-9 w-9 place-items-center rounded-full border border-line bg-[#111114] text-sm transition disabled:opacity-40",
                  favorited ? "text-gold" : "text-muted hover:text-gold",
                )}
              >
                {favorited ? "★" : "☆"}
              </button>
              <label className="hidden items-center gap-1.5 md:flex">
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
                  className="h-1 w-16 cursor-pointer accent-gold lg:w-20"
                />
              </label>
              <button
                type="button"
                className="inline-flex h-9 shrink-0 items-center rounded-full bg-[#D4AF37] px-3.5 text-sm font-semibold text-ink transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                disabled={!track}
                onClick={() => track && openLicense(track)}
              >
                Buy
              </button>
              <button
                type="button"
                className="grid h-9 w-9 place-items-center rounded-full border border-[#D4AF37]/50 bg-[#111114] text-gold transition hover:bg-panel-hover"
                aria-expanded={expanded}
                aria-label={expanded ? "Collapse Walkman deck" : "Expand Walkman deck"}
                onClick={() => setExpanded((open) => !open)}
              >
                {expanded ? "v" : "^"}
              </button>
            </div>
          </div>
          <div className="mt-1 flex justify-between text-[10px] tabular-nums text-muted sm:hidden">
            <span>{clock(time)}</span>
            <span>{clock(duration)}</span>
          </div>
        </div>
      </div>
    </>
  );
}

function ScrubBar({
  time,
  duration,
  progress,
  disabled,
  onSeek,
  tall,
}: {
  time: number;
  duration: number;
  progress: number;
  disabled: boolean;
  onSeek: (next: number) => void;
  tall?: boolean;
}) {
  return (
    <div className={cx("relative", tall ? "h-3" : "h-2")}>
      <div className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-[#262626]">
        <div className="relative h-full rounded-full bg-studio" style={{ width: `${progress}%` }}>
          <span className="absolute top-1/2 right-0 h-2.5 w-2.5 translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow" />
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={duration || 12}
        step={0.01}
        value={Math.min(time, duration || 12)}
        disabled={disabled}
        aria-label="Playback position"
        onChange={(event) => onSeek(Number(event.target.value))}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
      />
    </div>
  );
}

function DockIconButton({
  label,
  onClick,
  disabled,
  pressed,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "grid h-8 w-8 place-items-center rounded-full text-secondary transition hover:text-foreground disabled:opacity-40",
        pressed && "text-gold",
      )}
    >
      {children}
    </button>
  );
}

function TransportIconButton({
  label,
  onClick,
  disabled,
  pressed,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "grid h-10 w-10 place-items-center rounded-full border border-[#262626] bg-[#111114] text-secondary transition hover:border-gold/40 hover:text-foreground disabled:opacity-40",
        pressed && "border-gold text-gold",
      )}
    >
      {children}
    </button>
  );
}

function padClock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const remain = whole % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remain).padStart(2, "0")}`;
}

function PlayIcon({ className = "ml-0.5 h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="currentColor" d="M8 5.5v13l11-6.5-11-6.5z" />
    </svg>
  );
}

function PauseIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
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

function RepeatIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="currentColor"
        d="M7 7h11v3l4-3.5L18 3v3H6a1 1 0 0 0-1 1v5h2V7zm10 10H6v-3l-4 3.5L6 21v-3h12a1 1 0 0 0 1-1v-5h-2v5z"
      />
    </svg>
  );
}

function SectionLoopIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="currentColor"
        d="M8 6h8a4 4 0 0 1 4 4v1h-2V10a2 2 0 0 0-2-2H8v2.5L4 7.5 8 4.5V6zm8 12H8a4 4 0 0 1-4-4v-1h2v1a2 2 0 0 0 2 2h8v-2.5l4 3-4 3V18z"
      />
    </svg>
  );
}

function VolumeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-muted" aria-hidden="true">
      <path
        fill="currentColor"
        d="M4 9h3.2L12 5.5v13L7.2 15H4V9zm11.2 1.2a2.8 2.8 0 0 1 0 3.6l-1.2-1.2a1.2 1.2 0 0 0 0-1.2l1.2-1.2zm2.1-2.2a5.8 5.8 0 0 1 0 8l-1.3-1.3a4 4 0 0 0 0-5.4l1.3-1.3z"
      />
    </svg>
  );
}
