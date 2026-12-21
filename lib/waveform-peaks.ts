const peakCache = new Map<string, number[]>();

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic fallback bars from track id (stable across mounts). */
export function seededPeaks(trackId: string, bars = 64): number[] {
  let seed = hashSeed(trackId || "track");
  const peaks: number[] = [];
  for (let i = 0; i < bars; i += 1) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    const a = (seed % 1000) / 1000;
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    const b = (seed % 1000) / 1000;
    // Mild envelope so edges aren't flat noise.
    const envelope = 0.55 + 0.45 * Math.sin((Math.PI * i) / Math.max(1, bars - 1));
    peaks.push(Math.min(1, Math.max(0.12, (0.35 + a * 0.45 + b * 0.2) * envelope)));
  }
  return peaks;
}

function peaksFromBuffer(buffer: AudioBuffer, bars: number): number[] {
  const channel = buffer.getChannelData(0);
  const block = Math.max(1, Math.floor(channel.length / bars));
  const peaks: number[] = [];
  for (let i = 0; i < bars; i += 1) {
    const start = i * block;
    const end = Math.min(channel.length, start + block);
    let peak = 0;
    for (let j = start; j < end; j += 1) {
      const v = Math.abs(channel[j] ?? 0);
      if (v > peak) peak = v;
    }
    peaks.push(peak);
  }
  const max = peaks.reduce((m, v) => (v > m ? v : m), 0.0001);
  return peaks.map((v) => Math.min(1, Math.max(0.08, v / max)));
}

/**
 * Prefer real peaks via decodeAudioData when CORS allows; otherwise seeded bars.
 * Results are cached by track id + bar count.
 */
export async function loadWaveformPeaks(input: {
  trackId: string;
  src: string;
  bars?: number;
  signal?: AbortSignal;
}): Promise<number[]> {
  const bars = input.bars ?? 64;
  const cacheKey = `${input.trackId}::${bars}`;
  const cached = peakCache.get(cacheKey);
  if (cached) return cached;

  const fallback = seededPeaks(input.trackId, bars);
  const src = (input.src || "").trim();
  if (!src || typeof window === "undefined" || !window.AudioContext) {
    peakCache.set(cacheKey, fallback);
    return fallback;
  }

  try {
    const response = await fetch(src, {
      mode: "cors",
      credentials: "omit",
      signal: input.signal,
    });
    if (!response.ok) {
      peakCache.set(cacheKey, fallback);
      return fallback;
    }
    const raw = await response.arrayBuffer();
    if (input.signal?.aborted) return fallback;
    const ctx = new AudioContext();
    try {
      const buffer = await ctx.decodeAudioData(raw.slice(0));
      const peaks = peaksFromBuffer(buffer, bars);
      peakCache.set(cacheKey, peaks);
      return peaks;
    } finally {
      void ctx.close();
    }
  } catch {
    peakCache.set(cacheKey, fallback);
    return fallback;
  }
}
