"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/format";

async function rmsGain(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not load preview audio.");
  const buffer = await response.arrayBuffer();
  const Ctx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return 1;
  const ctx = new Ctx();
  try {
    const decoded = await ctx.decodeAudioData(buffer.slice(0));
    const channel = decoded.getChannelData(0);
    let sum = 0;
    const step = Math.max(1, Math.floor(channel.length / 48_000));
    let count = 0;
    for (let i = 0; i < channel.length; i += step) {
      const sample = channel[i] ?? 0;
      sum += sample * sample;
      count += 1;
    }
    return Math.sqrt(sum / Math.max(1, count));
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

export function InstantMasterAb({ rawUrl, masterUrl }: { rawUrl: string; masterUrl: string }) {
  const rawRef = useRef<HTMLAudioElement | null>(null);
  const masterRef = useRef<HTMLAudioElement | null>(null);
  const [side, setSide] = useState<"raw" | "master">("master");
  const [playing, setPlaying] = useState(false);
  const [gains, setGains] = useState({ raw: 1, master: 1 });

  useEffect(() => {
    let active = true;
    Promise.all([rmsGain(rawUrl), rmsGain(masterUrl)])
      .then(([rawRms, masterRms]) => {
        if (!active) return;
        const target = Math.max(rawRms, masterRms, 0.0001);
        setGains({
          raw: Math.min(2.5, target / Math.max(rawRms, 0.0001)),
          master: Math.min(2.5, target / Math.max(masterRms, 0.0001)),
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [rawUrl, masterUrl]);

  useEffect(() => {
    if (rawRef.current) rawRef.current.volume = Math.min(1, gains.raw);
    if (masterRef.current) masterRef.current.volume = Math.min(1, gains.master);
  }, [gains]);

  function toggle() {
    const current = side === "raw" ? rawRef.current : masterRef.current;
    const other = side === "raw" ? masterRef.current : rawRef.current;
    if (!current) return;
    if (playing) {
      current.pause();
      other?.pause();
      setPlaying(false);
      return;
    }
    if (other) {
      other.pause();
      current.currentTime = other.currentTime || current.currentTime;
    }
    void current.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }

  function switchSide(next: "raw" | "master") {
    const from = side === "raw" ? rawRef.current : masterRef.current;
    const to = next === "raw" ? rawRef.current : masterRef.current;
    const time = from?.currentTime ?? 0;
    from?.pause();
    if (to) {
      to.currentTime = time;
      if (playing) void to.play().catch(() => setPlaying(false));
    }
    setSide(next);
  }

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-black/30 p-4">
      <p className="text-xs font-semibold tracking-[0.16em] text-[#E11D2E] uppercase">Level-matched A/B</p>
      <p className="mt-1 text-sm text-secondary">Compare the uploaded mix with the Instant AI Master at matched loudness.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => switchSide("raw")}
          className={cx(
            "rounded-full border px-3 py-1.5 text-xs font-semibold",
            side === "raw" ? "border-[#E11D2E] bg-[#E11D2E] text-white" : "border-white/12 text-secondary",
          )}
        >
          A · Original
        </button>
        <button
          type="button"
          onClick={() => switchSide("master")}
          className={cx(
            "rounded-full border px-3 py-1.5 text-xs font-semibold",
            side === "master" ? "border-[#E11D2E] bg-[#E11D2E] text-white" : "border-white/12 text-secondary",
          )}
        >
          B · Master
        </button>
        <button
          type="button"
          onClick={toggle}
          className="rounded-full border border-white/12 px-3 py-1.5 text-xs font-semibold text-white"
        >
          {playing ? "Pause" : "Play"}
        </button>
      </div>
      <audio ref={rawRef} src={rawUrl} preload="auto" crossOrigin="anonymous" className="hidden" />
      <audio ref={masterRef} src={masterUrl} preload="auto" crossOrigin="anonymous" className="hidden" />
    </div>
  );
}
