/** Ambient Jazz/Blues bed — site-wide prefs saved by admin/owner accounts. */

export const AMBIENT_BED_SRC = "/audio/jazz-blues-bed.mp3";
export const AMBIENT_ENABLED_KEY = "10k-ambient-jazz-blues-enabled";
export const AMBIENT_VOLUME_KEY = "10k-ambient-jazz-blues-volume";
export const AMBIENT_EVENT = "10k-ambient-bed";

export const AMBIENT_VOLUME_MIN = 0;
export const AMBIENT_VOLUME_MAX = 0.2;
export const AMBIENT_VOLUME_STEP = 0.01;
export const AMBIENT_VOLUME_DEFAULT = 0.06;

export type AmbientBedPrefs = {
  enabled: boolean;
  volume: number;
};

export type AmbientBedDetail = AmbientBedPrefs & { source?: string };

export function clampAmbientVolume(value: number): number {
  if (!Number.isFinite(value)) return AMBIENT_VOLUME_DEFAULT;
  const stepped = Math.round(value / AMBIENT_VOLUME_STEP) * AMBIENT_VOLUME_STEP;
  return Math.min(AMBIENT_VOLUME_MAX, Math.max(AMBIENT_VOLUME_MIN, Number(stepped.toFixed(2))));
}

export function readAmbientPrefs(): AmbientBedPrefs {
  return { enabled: false, volume: AMBIENT_VOLUME_DEFAULT };
}

export function writeAmbientEnabled(enabled: boolean) {
  void enabled;
}

export function writeAmbientVolume(volume: number) {
  void volume;
}

export function writeAmbientPrefs(prefs: AmbientBedPrefs) {
  void prefs;
}

export function dispatchAmbientPrefs(detail: AmbientBedDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<AmbientBedDetail>(AMBIENT_EVENT, { detail }));
}

export function ambientVolumePercent(volume: number): string {
  return `${Math.round(clampAmbientVolume(volume) * 100)}%`;
}

/** True when an HTMLMediaElement is actively audible (playing and not muted/zero). */
export function mediaIsAudible(el: HTMLMediaElement): boolean {
  if (el.dataset.ambientBed === "1") return false;
  if (el.paused || el.ended) return false;
  if (el.muted) return false;
  if ((el.volume ?? 0) <= 0.001) return false;
  return true;
}
