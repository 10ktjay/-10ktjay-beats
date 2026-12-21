/**
 * 45s unpaid preview window helpers.
 *
 * Storefront players enforce [start, start+PREVIEW_CLIP_SECONDS] in the client.
 * Server-side ffmpeg trim is intentionally not applied — preview assets stay full
 * length so owners can retarget the window without re-encoding. The media proxy
 * still streams the whole preview file; only playback seeks are clamped.
 */

export const PREVIEW_CLIP_SECONDS = 45;

/** Owner-selectable preview window mode (distinct from Full Mix / Layers toggle). */
export type PreviewMode = "first45" | "manual" | "auto";

export const PREVIEW_MODES: readonly PreviewMode[] = ["first45", "manual", "auto"] as const;

export function isPreviewMode(value: unknown): value is PreviewMode {
  return value === "first45" || value === "manual" || value === "auto";
}

export function parsePreviewMode(value: unknown, fallback: PreviewMode = "first45"): PreviewMode {
  return isPreviewMode(value) ? value : fallback;
}

/** Clamp start to [0, max(0, duration - PREVIEW_CLIP_SECONDS)]. */
export function clampClipStart(startSec: number, durationSec: number): number {
  const start = Number.isFinite(startSec) ? Math.trunc(startSec) : 0;
  const duration = Number.isFinite(durationSec) ? durationSec : 0;
  const maxStart = Math.max(0, duration - PREVIEW_CLIP_SECONDS);
  return Math.min(Math.max(0, start), Math.trunc(maxStart));
}

export type PreviewWindow = {
  start: number;
  end: number;
  duration: number;
};

/**
 * Resolve the unpaid preview window for a beat/track.
 * first45 always starts at 0; manual/auto use the stored start (clamped).
 */
export function resolvePreviewWindow(
  opts: {
    previewMode?: PreviewMode | null;
    previewStartSec?: number | null;
    durationSec?: number | null;
  },
  audioDurationSec = 0,
): PreviewWindow {
  const duration =
    Number.isFinite(audioDurationSec) && audioDurationSec > 0
      ? audioDurationSec
      : Number.isFinite(opts.durationSec) && (opts.durationSec as number) > 0
        ? (opts.durationSec as number)
        : 0;
  const mode = parsePreviewMode(opts.previewMode);
  const rawStart = mode === "first45" ? 0 : Number(opts.previewStartSec) || 0;
  const start = clampClipStart(rawStart, duration);
  const end =
    duration > 0
      ? Math.min(duration, start + PREVIEW_CLIP_SECONDS)
      : start + PREVIEW_CLIP_SECONDS;
  return { start, end, duration };
}

export function clampSeekToPreviewWindow(time: number, window: PreviewWindow): number {
  const t = Number.isFinite(time) ? time : window.start;
  const max = Math.max(window.start, window.end - 0.05);
  return Math.min(Math.max(window.start, t), max);
}

/**
 * Find the loudest contiguous PREVIEW_CLIP_SECONDS window via decodeAudioData RMS.
 * Stride ~0.25s. Returns 0 on CORS / decode / Web Audio failure.
 */
export async function findHottest45sStart(
  url: string,
  options?: { signal?: AbortSignal; strideSec?: number },
): Promise<number> {
  const strideSec = options?.strideSec && options.strideSec > 0 ? options.strideSec : 0.25;
  try {
    const response = await fetch(url, {
      mode: "cors",
      credentials: "omit",
      signal: options?.signal,
    });
    if (!response.ok) return 0;
    const buffer = await response.arrayBuffer();
    if (options?.signal?.aborted) return 0;

    const Ctx =
      typeof window !== "undefined"
        ? window.AudioContext ||
          (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!Ctx) return 0;

    const audioCtx = new Ctx();
    try {
      const decoded = await audioCtx.decodeAudioData(buffer.slice(0));
      const duration = decoded.duration;
      if (!(duration > 0)) return 0;
      if (duration <= PREVIEW_CLIP_SECONDS) return 0;

      const channel = decoded.getChannelData(0);
      const sampleRate = decoded.sampleRate || 44100;
      const windowSamples = Math.max(1, Math.floor(PREVIEW_CLIP_SECONDS * sampleRate));
      const strideSamples = Math.max(1, Math.floor(strideSec * sampleRate));
      const maxStartSample = Math.max(0, channel.length - windowSamples);

      let bestStart = 0;
      let bestEnergy = -1;

      for (let start = 0; start <= maxStartSample; start += strideSamples) {
        let sum = 0;
        const end = start + windowSamples;
        for (let i = start; i < end; i += 1) {
          const s = channel[i] ?? 0;
          sum += s * s;
        }
        const rms = Math.sqrt(sum / windowSamples);
        if (rms > bestEnergy) {
          bestEnergy = rms;
          bestStart = start;
        }
      }

      return clampClipStart(bestStart / sampleRate, duration);
    } finally {
      await audioCtx.close().catch(() => undefined);
    }
  } catch {
    return 0;
  }
}

/** Normalize preview window fields for uploads.metadata / API bodies. */
export function normalizePreviewClipMeta(
  input: {
    preview_mode?: unknown;
    preview_start_sec?: unknown;
    duration_sec?: unknown;
    previewMode?: unknown;
    previewStartSec?: unknown;
    durationSec?: unknown;
  },
  durationFallback?: number | null,
): {
  preview_mode: PreviewMode;
  preview_start_sec: number;
  duration_sec: number | null;
} {
  const mode = parsePreviewMode(input.preview_mode ?? input.previewMode);
  const durationRaw = input.duration_sec ?? input.durationSec ?? durationFallback;
  const duration =
    typeof durationRaw === "number" && Number.isFinite(durationRaw) && durationRaw > 0
      ? Math.round(durationRaw)
      : null;
  const startRaw = Number(input.preview_start_sec ?? input.previewStartSec ?? 0);
  const start =
    mode === "first45"
      ? 0
      : clampClipStart(Number.isFinite(startRaw) ? startRaw : 0, duration ?? 0);
  return {
    preview_mode: mode,
    preview_start_sec: start,
    duration_sec: duration,
  };
}
