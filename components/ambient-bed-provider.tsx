"use client";

import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AMBIENT_BED_SRC,
  AMBIENT_EVENT,
  AMBIENT_VOLUME_DEFAULT,
  ambientVolumePercent,
  clampAmbientVolume,
  mediaIsAudible,
  readAmbientPrefs,
  writeAmbientEnabled,
  writeAmbientPrefs,
  writeAmbientVolume,
  type AmbientBedDetail,
  type AmbientBedPrefs,
} from "@/lib/ambient-bed";
import { useStudio } from "@/components/studio-provider";

type AmbientBedContextValue = AmbientBedPrefs & {
  autoMuted: boolean;
  setEnabled: (enabled: boolean) => void;
  setVolume: (volume: number) => void;
  toggleEnabled: () => void;
  volumeLabel: string;
};

const AmbientBedContext = createContext<AmbientBedContextValue | null>(null);

export function useAmbientBed() {
  const value = useContext(AmbientBedContext);
  if (!value) throw new Error("useAmbientBed must be used within AmbientBedProvider");
  return value;
}

function otherMediaAudible(exclude: HTMLAudioElement | null): boolean {
  if (typeof document === "undefined") return false;
  const nodes = document.querySelectorAll<HTMLMediaElement>("audio, video");
  for (const el of nodes) {
    if (exclude && el === exclude) continue;
    if (mediaIsAudible(el)) return true;
  }
  return false;
}

export function AmbientBedProvider({ children }: { children: ReactNode }) {
  const { playing: studioPlaying } = useStudio();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeRafRef = useRef<number | null>(null);
  const savedVolumeRef = useRef(AMBIENT_VOLUME_DEFAULT);
  const enabledRef = useRef(false);
  const autoMutedRef = useRef(false);

  const [enabled, setEnabledState] = useState(false);
  const [volume, setVolumeState] = useState(AMBIENT_VOLUME_DEFAULT);
  const [autoMuted, setAutoMuted] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const cancelFade = useCallback(() => {
    if (fadeRafRef.current != null) {
      cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
  }, []);

  const fadeTo = useCallback(
    (target: number, ms = 320) => {
      const audio = audioRef.current;
      if (!audio) return;
      cancelFade();
      const start = audio.volume;
      const delta = target - start;
      if (Math.abs(delta) < 0.001) {
        audio.volume = Math.max(0, Math.min(1, target));
        return;
      }
      const started = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - started) / ms);
        const eased = t * (2 - t);
        audio.volume = Math.max(0, Math.min(1, start + delta * eased));
        if (t < 1) {
          fadeRafRef.current = requestAnimationFrame(step);
        } else {
          fadeRafRef.current = null;
        }
      };
      fadeRafRef.current = requestAnimationFrame(step);
    },
    [cancelFade],
  );

  const syncPlayback = useEffectEvent(() => {
    const audio = audioRef.current;
    if (!audio || !hydrated) return;

    const blocked = studioPlaying || otherMediaAudible(audio);
    const shouldPlay = enabledRef.current && !blocked;

    if (blocked && enabledRef.current) {
      if (!autoMutedRef.current) {
        autoMutedRef.current = true;
        setAutoMuted(true);
        cancelFade();
        fadeTo(0, 220);
        window.setTimeout(() => {
          const el = audioRef.current;
          if (!el) return;
          if (studioPlaying || otherMediaAudible(el)) {
            el.pause();
          }
        }, 240);
      } else if (!audio.paused) {
        cancelFade();
        audio.volume = 0;
        audio.pause();
      }
      return;
    }

    // Clear auto-mute only when all other media are quiet and toggle is ON.
    if (autoMutedRef.current && enabledRef.current && !blocked) {
      autoMutedRef.current = false;
      setAutoMuted(false);
    }

    if (!shouldPlay) {
      cancelFade();
      if (!audio.paused) {
        fadeTo(0, 200);
        window.setTimeout(() => {
          const el = audioRef.current;
          if (el && (!enabledRef.current || studioPlaying || otherMediaAudible(el))) {
            el.pause();
          }
        }, 220);
      }
      return;
    }

    const target = clampAmbientVolume(savedVolumeRef.current);
    if (audio.paused) {
      audio.volume = 0;
      void audio.play().then(() => fadeTo(target, 420)).catch(() => {
        /* autoplay blocked until user gesture — pill/settings toggle counts */
      });
    } else {
      fadeTo(target, 280);
    }
  });

  useEffect(() => {
    const prefs = readAmbientPrefs();
    enabledRef.current = prefs.enabled;
    savedVolumeRef.current = prefs.volume;
    startTransition(() => {
      setEnabledState(prefs.enabled);
      setVolumeState(prefs.volume);
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    savedVolumeRef.current = volume;
  }, [volume]);

  useEffect(() => {
    const audio = new Audio();
    audio.dataset.ambientBed = "1";
    audio.preload = "none";
    audio.loop = true;
    audio.volume = 0;
    audio.src = AMBIENT_BED_SRC;
    audioRef.current = audio;
    return () => {
      cancelFade();
      audio.pause();
      audio.removeAttribute("src");
      audioRef.current = null;
    };
  }, [cancelFade]);

  useEffect(() => {
    if (!hydrated) return;
    syncPlayback();
  }, [hydrated, enabled, volume, studioPlaying]);

  useEffect(() => {
    if (!hydrated) return;

    const onMediaEvent = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLMediaElement)) return;
      if (target.dataset.ambientBed === "1") return;
      syncPlayback();
    };

    document.addEventListener("play", onMediaEvent, true);
    document.addEventListener("pause", onMediaEvent, true);
    document.addEventListener("ended", onMediaEvent, true);
    document.addEventListener("volumechange", onMediaEvent, true);

    const onPrefs = (event: Event) => {
      const detail = (event as CustomEvent<AmbientBedDetail>).detail;
      if (!detail) return;
      enabledRef.current = Boolean(detail.enabled);
      savedVolumeRef.current = clampAmbientVolume(detail.volume);
      setEnabledState(enabledRef.current);
      setVolumeState(savedVolumeRef.current);
      syncPlayback();
    };
    window.addEventListener(AMBIENT_EVENT, onPrefs);

    const poll = window.setInterval(() => syncPlayback(), 1200);

    return () => {
      document.removeEventListener("play", onMediaEvent, true);
      document.removeEventListener("pause", onMediaEvent, true);
      document.removeEventListener("ended", onMediaEvent, true);
      document.removeEventListener("volumechange", onMediaEvent, true);
      window.removeEventListener(AMBIENT_EVENT, onPrefs);
      window.clearInterval(poll);
    };
  }, [hydrated]);

  const setEnabled = useCallback((next: boolean) => {
    enabledRef.current = next;
    setEnabledState(next);
    writeAmbientEnabled(next);
    if (!next) {
      autoMutedRef.current = false;
      setAutoMuted(false);
    }
  }, []);

  const setVolume = useCallback((next: number) => {
    const clamped = clampAmbientVolume(next);
    savedVolumeRef.current = clamped;
    setVolumeState(clamped);
    writeAmbientVolume(clamped);
  }, []);

  const toggleEnabled = useCallback(() => {
    setEnabled(!enabledRef.current);
  }, [setEnabled]);

  const value: AmbientBedContextValue = {
    enabled,
    volume,
    autoMuted,
    setEnabled,
    setVolume,
    toggleEnabled,
    volumeLabel: ambientVolumePercent(volume),
  };

  return <AmbientBedContext.Provider value={value}>{children}</AmbientBedContext.Provider>;
}

/** Optional helper for tests / settings that write prefs without the provider mounted. */
export function persistAmbientPrefs(prefs: AmbientBedPrefs) {
  writeAmbientPrefs(prefs);
}
