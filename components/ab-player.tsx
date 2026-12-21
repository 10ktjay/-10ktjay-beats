"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { AUDIO_EVENT, claimAudio, type AudioSource } from "@/lib/audio-bus";
import { clock, cx } from "@/lib/format";

const DEFAULT_SOURCES = {
  raw: "/audio/raw-mix.wav",
  master: "/audio/mastered-mix.wav",
} as const;

const WAVE_BARS = 160;
const BASE_RPM = 33.333;
const PITCH_MIN = 0.85;
const PITCH_MAX = 1.15;

type Peaks = Float32Array;

function equalPower(crossfade: number) {
  const x = Math.min(1, Math.max(0, crossfade));
  const angle = x * (Math.PI / 2);
  return { a: Math.cos(angle), b: Math.sin(angle) };
}

async function extractPeaks(url: string, bars = WAVE_BARS): Promise<{ peaks: Peaks; duration: number }> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to load ${url}`);
  const buffer = await response.arrayBuffer();
  const Ctx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) throw new Error("Web Audio unavailable");
  const audioCtx = new Ctx();
  try {
    const decoded = await audioCtx.decodeAudioData(buffer.slice(0));
    const channel = decoded.getChannelData(0);
    const block = Math.max(1, Math.floor(channel.length / bars));
    const peaks = new Float32Array(bars);
    for (let i = 0; i < bars; i += 1) {
      let max = 0;
      const start = i * block;
      const end = Math.min(channel.length, start + block);
      for (let j = start; j < end; j += 1) {
        const v = Math.abs(channel[j] ?? 0);
        if (v > max) max = v;
      }
      peaks[i] = max;
    }
    return { peaks, duration: decoded.duration };
  } finally {
    await audioCtx.close().catch(() => undefined);
  }
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return reduced;
}

export function ABPlayer() {
  const rawRef = useRef<HTMLAudioElement | null>(null);
  const masterRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const gainARef = useRef<GainNode | null>(null);
  const gainBRef = useRef<GainNode | null>(null);
  const wiredRef = useRef(false);
  const playingRef = useRef(false);
  const syncingRef = useRef(false);
  const scratchRef = useRef<{ deck: "raw" | "master"; lastAngle: number; lastY: number; moved: boolean } | null>(null);

  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [crossfade, setCrossfade] = useState(0);
  const [pitch, setPitch] = useState(1);
  const [peaksA, setPeaksA] = useState<Peaks | null>(null);
  const [peaksB, setPeaksB] = useState<Peaks | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [sources, setSources] = useState<{ raw: string; master: string }>({ ...DEFAULT_SOURCES });
  const reducedMotion = usePrefersReducedMotion();

  const applyGains = useCallback((value: number) => {
    const { a, b } = equalPower(value);
    const now = ctxRef.current?.currentTime ?? 0;
    if (gainARef.current) {
      gainARef.current.gain.cancelScheduledValues(now);
      gainARef.current.gain.setTargetAtTime(a, now, 0.015);
    }
    if (gainBRef.current) {
      gainBRef.current.gain.cancelScheduledValues(now);
      gainBRef.current.gain.setTargetAtTime(b, now, 0.015);
    }
  }, []);

  const ensureGraph = useCallback(async () => {
    const raw = rawRef.current;
    const master = masterRef.current;
    if (!raw || !master) return null;

    if (!ctxRef.current) {
      const Ctx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      ctxRef.current = new Ctx();
    }
    const ctx = ctxRef.current;
    if (ctx.state === "suspended") await ctx.resume();

    if (!wiredRef.current) {
      const sourceA = ctx.createMediaElementSource(raw);
      const sourceB = ctx.createMediaElementSource(master);
      const gainA = ctx.createGain();
      const gainB = ctx.createGain();
      sourceA.connect(gainA).connect(ctx.destination);
      sourceB.connect(gainB).connect(ctx.destination);
      gainARef.current = gainA;
      gainBRef.current = gainB;
      wiredRef.current = true;
      applyGains(crossfade);
    }
    return ctx;
  }, [applyGains, crossfade]);

  const syncClocks = useCallback((next: number, from: "raw" | "master" | "both" = "both") => {
    const raw = rawRef.current;
    const master = masterRef.current;
    if (!raw || !master) return;
    syncingRef.current = true;
    const max = Math.max(0, (Number.isFinite(duration) && duration > 0 ? duration : Math.max(raw.duration || 0, master.duration || 0)) - 0.05);
    const clamped = Math.min(Math.max(0, next), max || next);
    if (from === "both" || from === "raw") raw.currentTime = clamped;
    if (from === "both" || from === "master") master.currentTime = clamped;
    setTime(clamped);
    requestAnimationFrame(() => {
      syncingRef.current = false;
    });
  }, [duration]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/ab-demos")
      .then((res) => res.json())
      .then((data: { ok?: boolean; demo?: { raw_url?: string; master_url?: string } | null }) => {
        if (cancelled) return;
        if (data?.demo?.raw_url && data?.demo?.master_url) {
          setSources({ raw: data.demo.raw_url, master: data.demo.master_url });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    Promise.all([extractPeaks(sources.raw), extractPeaks(sources.master)])
      .then(([raw, master]) => {
        if (cancelled) return;
        setPeaksA(raw.peaks);
        setPeaksB(master.peaks);
        setDuration(Math.max(raw.duration, master.duration));
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Could not decode A/B waveforms. Playback still works.");
          setReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [sources]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    applyGains(crossfade);
  }, [applyGains, crossfade]);

  useEffect(() => {
    const rate = pitch;
    if (rawRef.current) rawRef.current.playbackRate = rate;
    if (masterRef.current) masterRef.current.playbackRate = rate;
  }, [pitch]);

  useEffect(() => {
    const raw = rawRef.current;
    const master = masterRef.current;
    if (!raw || !master) return;

    const onTime = () => {
      if (syncingRef.current || scratchRef.current) return;
      const t = raw.currentTime || 0;
      setTime(t);
      if (Math.abs((master.currentTime || 0) - t) > 0.045) {
        syncingRef.current = true;
        master.currentTime = t;
        requestAnimationFrame(() => {
          syncingRef.current = false;
        });
      }
      if (Number.isFinite(raw.duration) && raw.duration > 0) {
        setDuration((d) => (d > 0 ? d : raw.duration));
      }
    };

    const onEnded = () => {
      setPlaying(false);
      playingRef.current = false;
      raw.pause();
      master.pause();
    };

    raw.addEventListener("timeupdate", onTime);
    raw.addEventListener("ended", onEnded);
    master.addEventListener("ended", onEnded);
    return () => {
      raw.removeEventListener("timeupdate", onTime);
      raw.removeEventListener("ended", onEnded);
      master.removeEventListener("ended", onEnded);
    };
  }, []);

  useEffect(() => {
    const onClaim = (event: Event) => {
      const source = (event as CustomEvent<AudioSource>).detail;
      if (source === "ab") return;
      rawRef.current?.pause();
      masterRef.current?.pause();
      setPlaying(false);
    };
    window.addEventListener(AUDIO_EVENT, onClaim);
    return () => window.removeEventListener(AUDIO_EVENT, onClaim);
  }, []);

  useEffect(() => {
    return () => {
      void ctxRef.current?.close().catch(() => undefined);
    };
  }, []);

  async function togglePlay() {
    const raw = rawRef.current;
    const master = masterRef.current;
    if (!raw || !master) return;

    if (playingRef.current) {
      raw.pause();
      master.pause();
      setPlaying(false);
      return;
    }

    claimAudio("ab");
    await ensureGraph();
    syncClocks(raw.currentTime || time, "both");
    try {
      await Promise.all([raw.play(), master.play()]);
      setPlaying(true);
    } catch {
      setPlaying(false);
      setError("Tap play again to unlock audio.");
    }
  }

  function snapCrossfade(value: number) {
    setCrossfade(value);
    applyGains(value);
  }

  function seekTo(next: number) {
    syncClocks(next, "both");
  }

  function angleFromPointer(el: HTMLElement, clientX: number, clientY: number) {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(clientY - cy, clientX - cx);
  }

  function onPlatterPointerDown(deck: "raw" | "master", event: ReactPointerEvent<HTMLDivElement>) {
    const el = event.currentTarget;
    el.setPointerCapture(event.pointerId);
    scratchRef.current = {
      deck,
      lastAngle: angleFromPointer(el, event.clientX, event.clientY),
      lastY: event.clientY,
      moved: false,
    };
  }

  function onPlatterPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const scratch = scratchRef.current;
    if (!scratch) return;
    const el = event.currentTarget;
    const nextAngle = angleFromPointer(el, event.clientX, event.clientY);
    let delta = nextAngle - scratch.lastAngle;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    // Fallback vertical drag for coarse mobile scrub when angle is tiny
    const dy = scratch.lastY - event.clientY;
    const fromAngle = (delta / (Math.PI * 2)) * 2.2;
    const fromDrag = dy * 0.012;
    const seekDelta = Math.abs(delta) > 0.01 ? fromAngle : fromDrag;
    if (Math.abs(seekDelta) > 0.002) scratch.moved = true;
    scratch.lastAngle = nextAngle;
    scratch.lastY = event.clientY;
    seekTo(time + seekDelta);
  }

  function onPlatterPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const scratch = scratchRef.current;
    if (!scratch) return;
    const moved = scratch.moved;
    const deck = scratch.deck;
    scratchRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* already released */
    }
    // Clean tap-to-cue on mobile / click without drag
    if (!moved) {
      snapCrossfade(deck === "raw" ? 0 : 1);
      void togglePlay();
    }
  }

  const spinSeconds = (60 / (BASE_RPM * pitch)) * (reducedMotion ? 0 : 1);
  const progress = duration > 0 ? time / duration : 0;

  return (
    <div className="glass-panel overflow-hidden rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-secondary uppercase">
            Dual-Deck A/B Monitor
            {playing ? (
              <span className="inline-flex items-center gap-1.5 text-[10px] tracking-wide text-[#FF5C7C] normal-case">
                <span className="status-live-dot" aria-hidden="true" />
                Live
              </span>
            ) : null}
          </p>
          <h2 className="mt-1 font-display text-xl font-semibold text-foreground">Raw vs Mixed &amp; Mastered</h2>
          <p className="mt-1 max-w-xl text-sm leading-6 text-secondary">
            Deck A is the raw bounce. Deck B is the mixed &amp; mastered print. Crossfade, pitch, scratch, and scrub the
            waveforms.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void togglePlay()}
          className={cx(
            "btn-crimson inline-flex h-11 min-w-28 items-center justify-center rounded-full px-5 text-sm font-semibold",
            playing && "pulse-ring",
          )}
          aria-label={playing ? "Pause dual decks" : "Play dual decks"}
        >
          {playing ? "Pause" : "Play both"}
        </button>
      </div>

      {error ? <p className="mt-3 text-xs text-secondary">{error}</p> : null}

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <TurntableDeck
          id="raw"
          title="Deck A · Raw"
          accent="#94a3b8"
          playing={playing}
          spinning={playing && !reducedMotion}
          spinSeconds={spinSeconds || 1.8}
          onPointerDown={(e) => onPlatterPointerDown("raw", e)}
          onPointerMove={onPlatterPointerMove}
          onPointerUp={onPlatterPointerUp}
        />
        <TurntableDeck
          id="master"
          title="Deck B · Mixed & Mastered"
          accent="#FF5C7C"
          playing={playing}
          spinning={playing && !reducedMotion}
          spinSeconds={spinSeconds || 1.8}
          onPointerDown={(e) => onPlatterPointerDown("master", e)}
          onPointerMove={onPlatterPointerMove}
          onPointerUp={onPlatterPointerUp}
        />
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Waveform
          label="Raw waveform"
          peaks={peaksA}
          progress={progress}
          color="#cbd5e1"
          activeColor="#FF5C7C"
          onSeek={seekTo}
          duration={duration}
          ready={ready}
        />
        <Waveform
          label="Master waveform"
          peaks={peaksB}
          progress={progress}
          color="#94a3b8"
          activeColor="#FF5C7C"
          onSeek={seekTo}
          duration={duration}
          ready={ready}
        />
      </div>

      <div className="mt-5 grid gap-4 border-t border-white/15 pt-4 lg:grid-cols-[1fr_auto_1fr]">
        <div>
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold tracking-wide text-secondary uppercase">
            <span>Crossfade</span>
            <span className="tabular-nums text-[#FF5C7C]">{Math.round(crossfade * 100)}% master</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={crossfade}
            aria-label="Equal-power crossfade"
            onChange={(event) => setCrossfade(Number(event.target.value))}
            className="h-1.5 w-full cursor-pointer accent-[#FF5C7C]"
          />
          <div className="mt-2 flex gap-2">
            {(
              [
                { label: "RAW", value: 0 },
                { label: "50/50", value: 0.5 },
                { label: "MASTER", value: 1 },
              ] as const
            ).map((snap) => (
              <button
                key={snap.label}
                type="button"
                onClick={() => snapCrossfade(snap.value)}
                className={cx(
                  "flex-1 rounded-full border px-2 py-1.5 text-[11px] font-bold tracking-wide transition",
                  Math.abs(crossfade - snap.value) < 0.02
                    ? "border-[#FF5C7C] bg-[#FF5C7C]/15 text-[#FF5C7C]"
                    : "border-white/15 bg-black/30 text-secondary hover:border-[#FF5C7C]/40 hover:text-foreground",
                )}
              >
                {snap.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col items-center justify-center gap-1 tabular-nums text-sm text-secondary">
          <span className="text-[#FF5C7C]">{clock(time)}</span>
          <span className="text-xs">/</span>
          <span>{clock(duration)}</span>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold tracking-wide text-secondary uppercase">
            <span>Pitch / speed</span>
            <span className="tabular-nums text-[#FF5C7C]">
              {(pitch * 100 - 100 >= 0 ? "+" : "")}
              {(pitch * 100 - 100).toFixed(1)}% · {(BASE_RPM * pitch).toFixed(1)} RPM
            </span>
          </div>
          <input
            type="range"
            min={PITCH_MIN}
            max={PITCH_MAX}
            step={0.001}
            value={pitch}
            aria-label="Pitch and platter speed"
            onChange={(event) => setPitch(Number(event.target.value))}
            className="h-1.5 w-full cursor-pointer accent-[#FF5C7C]"
          />
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-semibold text-secondary hover:border-[#FF5C7C]/40 hover:text-foreground"
              onClick={() => setPitch(1)}
            >
              Reset 0%
            </button>
          </div>
        </div>
      </div>

      <audio ref={rawRef} src={sources.raw} preload="auto" crossOrigin="anonymous" className="hidden" />
      <audio ref={masterRef} src={sources.master} preload="auto" crossOrigin="anonymous" className="hidden" />
    </div>
  );
}

function TurntableDeck({
  id,
  title,
  accent,
  playing,
  spinning,
  spinSeconds,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: {
  id: string;
  title: string;
  accent: string;
  playing: boolean;
  spinning: boolean;
  spinSeconds: number;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3 backdrop-blur-xl sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold tracking-wide text-secondary uppercase">{title}</p>
        <span className="h-2 w-2 rounded-full" style={{ background: accent, boxShadow: `0 0 12px ${accent}` }} />
      </div>
      <div className="relative mx-auto aspect-square w-full max-w-[240px]">
        <div
          className="absolute inset-[8%] rounded-full border border-white/10 bg-[#09090b]"
          aria-hidden="true"
        />
        <div
          role="slider"
          aria-label={`${title} platter — drag to scratch, tap to cue and play`}
          tabIndex={0}
          className={cx("tt-platter absolute inset-[12%] touch-none rounded-full", spinning && "is-spinning")}
          style={spinning ? { animationDuration: `${spinSeconds}s` } : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="tt-strobe absolute inset-0 rounded-full" />
          <div className="tt-label absolute inset-[34%] grid place-items-center rounded-full">
            <span className="px-2 text-center text-[10px] font-bold tracking-[0.14em] text-white uppercase">
              {id === "raw" ? "RAW" : "MASTER"}
            </span>
          </div>
        </div>
        <div
          className={cx("tt-tonearm absolute top-[6%] right-[4%] h-[62%] w-[42%]", playing ? "is-cued" : "is-parked")}
          aria-hidden="true"
        >
          <div className="absolute top-[8%] right-[18%] h-3 w-3 rounded-full border border-white/30 bg-[#1f1f24]" />
          <div
            className="absolute top-[10%] right-[20%] h-[78%] w-[3px] origin-top rounded-full"
            style={{ background: `linear-gradient(${accent}, #64748b)` }}
          />
          <div
            className="absolute bottom-[12%] left-[8%] h-3 w-5 rounded-sm border border-white/20"
            style={{ background: accent, opacity: 0.85 }}
          />
        </div>
      </div>
      <p className="mt-3 text-center text-[11px] text-muted">Drag to scratch · tap to cue / play</p>
    </div>
  );
}

function Waveform({
  label,
  peaks,
  progress,
  color,
  activeColor,
  onSeek,
  duration,
  ready,
}: {
  label: string;
  peaks: Peaks | null;
  progress: number;
  color: string;
  activeColor: string;
  onSeek: (time: number) => void;
  duration: number;
  ready: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !peaks) return;
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const mid = height / 2;
    const barW = width / peaks.length;
    const played = Math.floor(peaks.length * progress);

    for (let i = 0; i < peaks.length; i += 1) {
      const amp = Math.max(0.04, peaks[i] ?? 0);
      const h = amp * (height * 0.86);
      ctx.fillStyle = i <= played ? activeColor : color;
      ctx.globalAlpha = i <= played ? 0.95 : 0.45;
      ctx.fillRect(i * barW + 0.5, mid - h / 2, Math.max(1, barW - 1), h);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = activeColor;
    ctx.fillRect(Math.min(width - 1, progress * width), 4, 2, height - 8);
  }, [activeColor, color, peaks, progress]);

  function pointerSeek(clientX: number) {
    const canvas = canvasRef.current;
    if (!canvas || duration <= 0) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  }

  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-secondary uppercase">{label}</p>
      <div className="overflow-hidden rounded-xl border border-white/15 bg-black/40">
        <canvas
          ref={canvasRef}
          className="h-16 w-full cursor-ew-resize touch-none sm:h-20"
          aria-label={`${label} scrubber`}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            pointerSeek(event.clientX);
          }}
          onPointerMove={(event) => {
            if (event.buttons === 0) return;
            pointerSeek(event.clientX);
          }}
        />
        {!ready ? <p className="px-3 py-2 text-[11px] text-muted">Loading waveform…</p> : null}
      </div>
    </div>
  );
}
