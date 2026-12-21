"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { resolveBeatSections, sectionForTime } from "@/lib/audio-sections";
import { cx } from "@/lib/format";
import { CoverArt } from "@/components/cover-art";
import { useStudio } from "@/components/studio-provider";
import { WaveformScrubber } from "@/components/waveform-scrubber";

type EqPreset = "flat" | "club" | "vocal";

const EQ_GAINS: Record<EqPreset, { low: number; mid: number; high: number }> = {
  flat: { low: 0, mid: 0, high: 0 },
  club: { low: 5.5, mid: -1.5, high: 3 },
  vocal: { low: -4, mid: 4.5, high: 1.5 },
};

const FAVORITES_KEY = "10k-walkman-favorites";
const RING_R = 18;
const RING_C = 2 * Math.PI * RING_R;

export function AudioDock() {
  const {
    track,
    playing,
    volume,
    loop,
    stemPreset,
    setStemPreset,
    togglePlay,
    stopTrack,
    setVolume,
    seek,
    loopSection,
    clearLoop,
    playTrack,
    openLicense,
    audioRef,
    catalogBeats,
    seekToast,
  } = useStudio();
  const pathname = usePathname();
  const pageMini = pathname === "/beats" || pathname === "/vault";

  const [timeState, setTimeState] = useState({ id: "", time: 0 });
  const [duration, setDuration] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [repeatTrack, setRepeatTrack] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  /* EQ is volume-curve only — MediaElementSource + cross-origin R2 without CORS
     produces silent playback while time still advances. Keep element output audible. */

  const queue = catalogBeats;
  const time = timeState.id === (track?.id ?? "") ? timeState.time : 0;
  const progress = duration > 0 ? Math.min(1, time / duration) : 0;
  const queueIndex = track ? queue.findIndex((beat) => beat.id === track.id) : -1;
  const queuePad =
    queueIndex >= 0
      ? `${String(queueIndex + 1).padStart(2, "0")} / ${String(Math.max(queue.length, 1)).padStart(2, "0")}`
      : `00 / ${String(Math.max(queue.length, 1)).padStart(2, "0")}`;
  const favorited = track ? favorites.includes(track.id) : false;
  const sections = useMemo(() => resolveBeatSections(track, duration), [track, duration]);

  useEffect(() => {
    if (!track) setExpanded(false);
  }, [track]);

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
    sync();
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
    if (!audio) return;
    const gains = EQ_GAINS[stemPreset];
    /* Mild element-volume shaping — never hijacks MediaElementSource */
    const boost = 1 + gains.low * 0.02 + gains.high * 0.015;
    audio.volume = Math.min(1, Math.max(0.05, volume * boost));
  }, [audioRef, stemPreset, volume]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  function skip(delta: number) {
    if (!track || queue.length === 0) return;
    const index = queue.findIndex((beat) => beat.id === track.id);
    if (index < 0) return;

    if (shuffle && delta !== 0) {
      if (queue.length < 2) return;
      let next = index;
      while (next === index) next = Math.floor(Math.random() * queue.length);
      playTrack(queue[next]);
      return;
    }

    playTrack(queue[(index + delta + queue.length) % queue.length]);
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
    loopSection(sectionForTime(sections, time));
  }

  function onSeek(next: number) {
    seek(next);
    setTimeState({ id: track?.id ?? "", time: next });
  }

  function onClose() {
    setExpanded(false);
    stopTrack();
  }

  if (!track) return null;

  return (
    <>
      {expanded ? (
        <button
          type="button"
          className="fixed inset-0 z-[39] cursor-default bg-black/45 backdrop-blur-[1px] transition-opacity duration-200"
          aria-label="Collapse player"
          onClick={() => setExpanded(false)}
        />
      ) : null}

      <div
        className={cx(
          "pointer-events-none fixed z-40 flex flex-col items-stretch gap-2",
          pageMini
            ? "inset-x-0 bottom-0 max-w-none px-0 sm:inset-x-0"
            : "inset-x-3 bottom-3 max-w-[calc(100vw-1.5rem)] sm:inset-x-auto sm:right-4 sm:bottom-4 sm:items-end",
          "animate-[headline-rise_0.28s_ease-out]",
        )}
      >
        {seekToast ? (
          <div
            role="status"
            className={cx(
              "pointer-events-none mx-auto rounded-full border border-[#E11D2E]/35 bg-[#0D0D0D]/92 px-3 py-1.5 text-[11px] text-[#F8FAFC] shadow-lg backdrop-blur-xl",
              pageMini ? "mb-1" : "sm:mr-0",
            )}
          >
            {seekToast}
          </div>
        ) : null}

        <div
          className={cx(
            "pointer-events-auto w-full origin-bottom overflow-hidden border border-[#E11D2E]/55 bg-[#0D0D0D]/92 shadow-[0_18px_48px_rgba(0,0,0,0.55),0_0_28px_rgba(225,29,46,0.18)] backdrop-blur-2xl transition duration-300 ease-out",
            pageMini ? "max-w-none rounded-t-2xl border-x-0 border-b-0" : "max-w-[22rem] rounded-2xl sm:ml-auto sm:origin-bottom-right",
            expanded
              ? "translate-y-0 scale-100 opacity-100"
              : "pointer-events-none absolute bottom-0 max-h-0 translate-y-2 scale-95 overflow-hidden opacity-0",
          )}
          aria-hidden={!expanded}
        >
          <div className="flex items-center justify-between border-b border-[#262626] px-3 py-2">
            <span className="text-[10px] font-semibold tracking-[0.16em] text-gold uppercase">Now playing</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="rounded-full px-2 py-1 text-[11px] font-semibold text-secondary transition hover:text-foreground"
                onClick={() => setExpanded(false)}
              >
                Minimize
              </button>
              <button
                type="button"
                className="grid h-7 w-7 place-items-center rounded-full text-secondary transition hover:bg-[#111114] hover:text-foreground"
                aria-label="Close player"
                onClick={onClose}
              >
                ×
              </button>
            </div>
          </div>

          <div className="flex gap-3 px-3 pt-3">
            <CoverArt title={track.title} gradient={track.gradient} coverUrl={track.coverUrl} className="h-16 w-16 shrink-0 rounded-xl border border-[#262626]" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-lg font-semibold text-foreground">{track.title}</p>
              <p className="mt-0.5 truncate text-xs text-secondary">
                {track.bpm} BPM · {track.key} · WAV 24-bit
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={favorited}
                  aria-label={favorited ? "Remove favorite" : "Favorite"}
                  onClick={toggleFavorite}
                  className={cx("text-sm transition", favorited ? "text-gold" : "text-muted hover:text-gold")}
                >
                  {favorited ? "★" : "☆"}
                </button>
                <span className="text-[11px] tabular-nums text-muted">{queuePad}</span>
              </div>
            </div>
          </div>

          <div className="px-3 pt-3">
            <div className="mb-1 flex items-center justify-between text-[11px] tabular-nums text-muted">
              <span>{padClock(time)}</span>
              <span>{padClock(duration)}</span>
            </div>
            <WaveformScrubber
              trackId={track.id}
              src={track.audio}
              time={time}
              duration={duration}
              onSeek={onSeek}
            />
          </div>

          <div className="flex items-center justify-center gap-2 px-3 py-3">
            <TransportIconButton
              label={shuffle ? "Disable shuffle" : "Shuffle"}
              pressed={shuffle}
              onClick={() => setShuffle((on) => !on)}
            >
              <ShuffleIcon />
            </TransportIconButton>
            <TransportIconButton label="Previous" onClick={() => skip(-1)}>
              <SkipIcon flip />
            </TransportIconButton>
            <button
              type="button"
              className={cx(
                "grid h-11 w-11 place-items-center rounded-full border border-[#E11D2E]/55 bg-studio text-white shadow-[0_0_18px_rgba(225,29,46,0.35)] transition hover:brightness-110",
                playing && "pulse-ring",
              )}
              onClick={togglePlay}
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
            </button>
            <TransportIconButton label="Next" onClick={() => skip(1)}>
              <SkipIcon />
            </TransportIconButton>
            <TransportIconButton
              label={repeatTrack ? "Disable repeat" : "Repeat track"}
              pressed={repeatTrack}
              onClick={() => setRepeatTrack((on) => !on)}
            >
              <RepeatIcon />
            </TransportIconButton>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5 px-3 pb-2">
            <TransportIconButton
              label={loop ? "Clear section loop" : "Loop section"}
              pressed={Boolean(loop)}
              onClick={toggleSectionLoop}
            >
              <SectionLoopIcon />
            </TransportIconButton>
            {sections.map((section) => (
              <button
                key={section.id}
                type="button"
                aria-pressed={loop?.id === section.id}
                onClick={() => loopSection(section)}
                className={cx(
                  "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
                  loop?.id === section.id
                    ? "border-gold bg-gold text-white"
                    : "border-line bg-[#111114] text-secondary hover:text-foreground",
                )}
              >
                {section.label}
              </button>
            ))}
          </div>

          <div className="border-t border-[#262626] px-3 py-3">
            <div className="mb-3 flex items-center gap-2">
              <VolumeIcon />
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                aria-label="Volume"
                onChange={(event) => setVolume(Number(event.target.value))}
                className="h-1 min-w-0 flex-1 cursor-pointer accent-gold"
              />
            </div>
            <div className="mb-3 flex gap-1.5">
              {(
                [
                  { id: "flat", label: "Flat" },
                  { id: "club", label: "Club" },
                  { id: "vocal", label: "Vocal" },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setStemPreset(preset.id)}
                  className={cx(
                    "flex-1 rounded-full border px-2 py-1.5 text-[11px] font-semibold transition",
                    stemPreset === preset.id
                      ? "border-gold bg-gold text-white"
                      : "border-line bg-[#111114] text-secondary hover:text-foreground",
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn-crimson w-full rounded-full py-2.5 text-sm font-semibold"
              onClick={() => openLicense(track)}
            >
              Add to cart
            </button>
          </div>
        </div>

        <div
          className={cx(
            "pointer-events-auto border border-[#E11D2E]/50 bg-[#0D0D0D]/92 shadow-[0_12px_36px_rgba(0,0,0,0.45),0_0_20px_rgba(225,29,46,0.16)] backdrop-blur-2xl transition duration-300 ease-out",
            "hover:border-[#E11D2E]/70 hover:shadow-[0_14px_40px_rgba(0,0,0,0.55),0_0_24px_rgba(225,29,46,0.22)]",
            pageMini
              ? "w-full max-w-none rounded-none border-x-0 border-b-0 px-3 py-2"
              : "flex w-full max-w-[min(100%,20rem)] items-center gap-1 rounded-full py-1.5 pr-1.5 pl-1.5 sm:ml-auto",
            expanded ? "opacity-90" : "opacity-100",
          )}
        >
          {pageMini ? (
            <div className="mx-auto flex w-full max-w-5xl flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-label={expanded ? "Player expanded" : `Open player for ${track.title}`}
                  onClick={() => setExpanded(true)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <CoverArt
                    title={track.title}
                    gradient={track.gradient}
                    coverUrl={track.coverUrl}
                    className="h-10 w-10 shrink-0 rounded-lg"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">{track.title}</span>
                    <span className="block truncate text-[11px] text-muted">
                      {playing ? "Playing" : "Paused"} · {padClock(time)} / {padClock(duration)}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={playing ? "Pause" : "Play"}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-studio text-white transition hover:brightness-110"
                  onClick={togglePlay}
                >
                  {playing ? <PauseIcon className="h-3.5 w-3.5" /> : <PlayIcon className="h-3.5 w-3.5" />}
                </button>
              </div>
              <WaveformScrubber
                trackId={track.id}
                src={track.audio}
                time={time}
                duration={duration}
                onSeek={onSeek}
                compact
              />
            </div>
          ) : (
            <>
              <button
                type="button"
                aria-expanded={expanded}
                aria-label={expanded ? "Player expanded" : `Open player for ${track.title}`}
                onClick={() => setExpanded(true)}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full text-left"
              >
                <span className="relative grid h-11 w-11 shrink-0 place-items-center">
                  <svg className="absolute inset-0 h-11 w-11 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
                    <circle cx="22" cy="22" r={RING_R} fill="none" stroke="#262626" strokeWidth="2.5" />
                    <circle
                      cx="22"
                      cy="22"
                      r={RING_R}
                      fill="none"
                      stroke="#E11D2E"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeDasharray={RING_C}
                      strokeDashoffset={RING_C * (1 - progress)}
                      className="transition-[stroke-dashoffset] duration-150 ease-linear"
                    />
                  </svg>
                  <CoverArt title={track.title} gradient={track.gradient} coverUrl={track.coverUrl} className="h-8 w-8 rounded-full" />
                </span>

                <span className="min-w-0 flex-1 pr-1">
                  <span className="block truncate text-sm font-semibold text-foreground">{track.title}</span>
                  <span className="block truncate text-[11px] text-muted">
                    {playing ? "Playing" : "Paused"} · {padClock(time)}
                  </span>
                </span>
              </button>

              <button
                type="button"
                aria-label={playing ? "Pause" : "Play"}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-studio text-white transition hover:brightness-110"
                onClick={togglePlay}
              >
                {playing ? <PauseIcon className="h-3.5 w-3.5" /> : <PlayIcon className="h-3.5 w-3.5" />}
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
}

function TransportIconButton({
  label,
  onClick,
  pressed,
  children,
}: {
  label: string;
  onClick: () => void;
  pressed?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cx(
        "grid h-9 w-9 place-items-center rounded-full border border-[#262626] bg-[#111114] text-secondary transition hover:border-gold/40 hover:text-foreground",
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

function ShuffleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="currentColor"
        d="M14.5 4h4.2v4.2l-1.5-1.5-3.2 3.2-1.4-1.4 3.2-3.2L14.5 4zM5 7h4.8l1.8 1.8-1.4 1.4L8.4 9H5V7zm0 8h3.4l7.2-7.2 1.4 1.4L9.8 16.4H5V15zm14.7 2.1-1.5 1.5H14.5l1.3-1.3-1.5-1.5L12.8 17H18.7l1.5 1.5-1.5 1.5z"
      />
    </svg>
  );
}

function VolumeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true">
      <path
        fill="currentColor"
        d="M4 9h3.2L12 5.5v13L7.2 15H4V9zm11.2 1.2a2.8 2.8 0 0 1 0 3.6l-1.2-1.2a1.2 1.2 0 0 0 0-1.2l1.2-1.2zm2.1-2.2a5.8 5.8 0 0 1 0 8l-1.3-1.3a4 4 0 0 0 0-5.4l1.3-1.3z"
      />
    </svg>
  );
}
