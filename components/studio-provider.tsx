"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { usePathname } from "next/navigation";
import { AUDIO_EVENT, claimAudio, type AudioSource } from "@/lib/audio-bus";
import {
  clampSeekToPreviewWindow,
  resolvePreviewWindow,
  type PreviewWindow,
} from "@/lib/previewClip";
import {
  resolveBeatTierPriceForBuyer,
  type SerializedCustomBeatPrice,
} from "@/lib/custom-beat-prices";
import type { AppliedPromo } from "@/lib/promo";
import { DEFAULT_SITE_SETTINGS, type SiteSettings } from "@/lib/site-cms";
import type { Beat, BeatSection, CartItem, LicenseId } from "@/lib/types";
import { AudioDock } from "@/components/audio-dock";
import { CartDrawer } from "@/components/cart-drawer";
import { LicenseModal } from "@/components/license-modal";

/** Unpaid storefront previews always use the owner 45s window. */
function previewWindowFor(beat: Beat | null | undefined, audioDuration = 0): PreviewWindow {
  return resolvePreviewWindow(
    {
      previewMode: beat?.previewWindowMode,
      previewStartSec: beat?.previewStartSec,
      durationSec: beat?.durationSec,
    },
    audioDuration,
  );
}

type StemPreset = "flat" | "club" | "vocal";

type StudioContextValue = {
  track: Beat | null;
  playing: boolean;
  volume: number;
  loop: BeatSection | null;
  stemPreset: StemPreset;
  setStemPreset: (preset: StemPreset) => void;
  playTrack: (beat: Beat) => void;
  togglePlay: () => void;
  stopTrack: () => void;
  setVolume: (volume: number) => void;
  seek: (time: number) => void;
  loopSection: (section: BeatSection) => void;
  clearLoop: () => void;
  seekToast: string | null;
  audioRef: RefObject<HTMLAudioElement | null>;
  items: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  mastering: boolean;
  setMastering: (on: boolean) => void;
  masterJobId: string;
  setMasterJobId: (id: string) => void;
  addToCart: (beat: Beat, license: LicenseId, options?: { openCart?: boolean }) => void;
  removeFromCart: (beatId: string) => void;
  lastAddedId: string | null;
  promo: AppliedPromo | null;
  setPromo: (promo: AppliedPromo | null) => void;
  clearPromo: () => void;
  licenseBeat: Beat | null;
  openLicense: (beat: Beat) => void;
  closeLicense: () => void;
  catalogQuery: string;
  setCatalogQuery: (query: string) => void;
  /** Live storefront queue for dock skip / shuffle (never hardcoded demos). */
  catalogBeats: Beat[];
  setCatalogBeats: (beats: Beat[]) => void;
  /** Live OCC site settings (license sheet + master sale). */
  siteSettings: SiteSettings;
  /** Signed-in buyer custom price overrides (from /api/buyer/beat-prices). */
  buyerCustomPrices: SerializedCustomBeatPrice[];
};

const StudioContext = createContext<StudioContextValue | null>(null);

export function useStudio() {
  const value = useContext(StudioContext);
  if (!value) throw new Error("useStudio must be used within StudioProvider");
  return value;
}

function stemSrcFor(beat: Beat, preset: StemPreset): string {
  if (preset === "club") return (beat.clubAudio || beat.audio || "").trim();
  if (preset === "vocal") return (beat.vocalAudio || beat.layersAudio || beat.audio || "").trim();
  return (beat.audio || "").trim();
}

function withStemAudio(beat: Beat, preset: StemPreset): Beat {
  const audio = stemSrcFor(beat, preset);
  return audio && audio !== beat.audio ? { ...beat, audio } : { ...beat, audio: audio || beat.audio };
}

export function StudioProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const preserveRef = useRef<{ time: number; playing: boolean } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const pathname = usePathname();
  const [route, setRoute] = useState(pathname);
  const [track, setTrack] = useState<Beat | null>(null);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolumeState] = useState(0.85);
  const [loop, setLoop] = useState<BeatSection | null>(null);
  const [stemPreset, setStemPresetState] = useState<StemPreset>("flat");
  const [seekToast, setSeekToast] = useState<string | null>(null);
  const [items, setItems] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [mastering, setMastering] = useState(false);
  const [masterJobId, setMasterJobId] = useState("");
  const [licenseBeat, setLicenseBeat] = useState<Beat | null>(null);
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogBeats, setCatalogBeats] = useState<Beat[]>([]);
  const [promo, setPromo] = useState<AppliedPromo | null>(null);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [buyerCustomPrices, setBuyerCustomPrices] = useState<SerializedCustomBeatPrice[]>([]);
  const settingsRef = useRef(siteSettings);
  settingsRef.current = siteSettings;
  const buyerPricesRef = useRef(buyerCustomPrices);
  buyerPricesRef.current = buyerCustomPrices;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const trackRef = useRef(track);
  trackRef.current = track;

  if (route !== pathname) {
    setRoute(pathname);
    setCartOpen(false);
    setLicenseBeat(null);
  }

  const showSeekToast = useCallback((message: string) => {
    setSeekToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setSeekToast(null), 1800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadBuyerPrices = () => {
      fetch("/api/buyer/beat-prices", { cache: "no-store" })
        .then((res) => res.json())
        .then((data: { ok?: boolean; prices?: SerializedCustomBeatPrice[] }) => {
          if (!active) return;
          setBuyerCustomPrices(Array.isArray(data?.prices) ? data.prices : []);
        })
        .catch(() => {
          if (!active) return;
          setBuyerCustomPrices([]);
        });
    };
    loadBuyerPrices();
    const onFocus = () => loadBuyerPrices();
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/site/content", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { ok?: boolean; settings?: SiteSettings }) => {
        if (!active || !data?.settings) return;
        setSiteSettings({ ...DEFAULT_SITE_SETTINGS, ...data.settings });
      })
      .catch(() => {
        /* keep defaults */
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = false;
    audio.volume = volume;
  }, [volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    /* Anonymous CORS so cross-origin R2 media can play; element output stays audible
       (do not route through MediaElementSource unless CORS is confirmed). */
    audio.crossOrigin = "anonymous";
    audio.preload = "metadata";
    audio.muted = false;
    if (!("playsInline" in audio)) {
      /* ignore */
    } else {
      (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
    }
  }, []);

  const applyPendingSeek = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || audio.readyState < 1) return;

    const preserve = preserveRef.current;
    if (preserve) {
      pendingSeekRef.current = preserve.time;
      setPlaying(preserve.playing);
      preserveRef.current = null;
    }

    if (pendingSeekRef.current == null) return;
    const next = pendingSeekRef.current;
    pendingSeekRef.current = null;
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    const window = previewWindowFor(trackRef.current, duration);
    audio.currentTime = clampSeekToPreviewWindow(next, window);
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onReady = () => applyPendingSeek();
    audio.addEventListener("loadedmetadata", onReady);
    audio.addEventListener("canplay", onReady);
    return () => {
      audio.removeEventListener("loadedmetadata", onReady);
      audio.removeEventListener("canplay", onReady);
    };
  }, [applyPendingSeek]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!track) {
      audio.pause();
      audio.removeAttribute("src");
      delete audio.dataset.track;
      pendingSeekRef.current = null;
      preserveRef.current = null;
      return;
    }

    const src = (track.audio || "").trim();
    if (!src || src.startsWith("/audio/")) {
      setPlaying(false);
      return;
    }

    const sameTrack = audio.dataset.track === track.id;
    const sameSrc = audio.getAttribute("src") === src;
    if (!sameTrack || !sameSrc) {
      if (sameTrack && !sameSrc && preserveRef.current == null) {
        preserveRef.current = {
          time: audio.currentTime || 0,
          playing: playingRef.current,
        };
      } else if (!sameTrack && pendingSeekRef.current == null && preserveRef.current == null) {
        // New unpaid preview: land on the owner-selected clip start.
        pendingSeekRef.current = previewWindowFor(track).start;
      }
      audio.dataset.track = track.id;
      audio.crossOrigin = "anonymous";
      audio.muted = false;
      audio.volume = volume;
      audio.src = src;
      audio.load();
    }

    if (!playing) {
      audio.pause();
      return;
    }

    audio.muted = false;
    audio.volume = volume;
    void audio.play().catch(() => setPlaying(false));
  }, [track, playing, volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => {
      if (loop) {
        audio.currentTime = loop.start;
        void audio.play().catch(() => setPlaying(false));
        return;
      }
      const window = previewWindowFor(
        trackRef.current,
        Number.isFinite(audio.duration) ? audio.duration : 0,
      );
      audio.currentTime = window.start;
      setPlaying(false);
    };
    audio.addEventListener("ended", onEnded);
    return () => audio.removeEventListener("ended", onEnded);
  }, [loop]);

  useEffect(() => {
    if (!playing || !loop) return;
    let frame = 0;
    const tick = () => {
      const audio = audioRef.current;
      if (audio && audio.currentTime >= loop.end) {
        audio.currentTime = loop.start;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, loop]);

  // Pause + reset when unpaid preview reaches the 45s window end.
  useEffect(() => {
    if (!playing || !track || loop) return;
    let frame = 0;
    const tick = () => {
      const audio = audioRef.current;
      if (audio) {
        const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
        const window = previewWindowFor(trackRef.current, duration);
        if (audio.currentTime >= window.end - 0.02) {
          audio.pause();
          audio.currentTime = window.start;
          setPlaying(false);
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, track, loop]);

  useEffect(() => {
    const onClaim = (event: Event) => {
      const source = (event as CustomEvent<AudioSource>).detail;
      if (source === "store") return;
      audioRef.current?.pause();
      setPlaying(false);
    };
    window.addEventListener(AUDIO_EVENT, onClaim);
    return () => window.removeEventListener(AUDIO_EVENT, onClaim);
  }, []);

  const playTrack = useCallback(
    (beat: Beat) => {
      const nextBeat = withStemAudio(beat, stemPreset);
      const current = trackRef.current;
      if (current?.id === nextBeat.id && current.audio === nextBeat.audio) {
        setPlaying((on) => {
          const next = !on;
          if (next) claimAudio("store");
          return next;
        });
        return;
      }

      if (current?.id === nextBeat.id && current.audio !== nextBeat.audio) {
        const audio = audioRef.current;
        preserveRef.current = {
          time: audio?.currentTime || 0,
          playing: playingRef.current,
        };
        setLoop(null);
        setTrack(nextBeat);
        claimAudio("store");
        return;
      }

      setLoop(null);
      setStemPresetState("flat");
      setTrack(withStemAudio(beat, "flat"));
      claimAudio("store");
      setPlaying(true);
    },
    [stemPreset],
  );

  const setStemPreset = useCallback(
    (preset: StemPreset) => {
      setStemPresetState(preset);
      const current = trackRef.current;
      if (!current) return;
      const next = withStemAudio(current, preset);
      if (next.audio === current.audio) return;
      const audio = audioRef.current;
      preserveRef.current = {
        time: audio?.currentTime || 0,
        playing: playingRef.current,
      };
      setTrack(next);
      claimAudio("store");
    },
    [],
  );

  const togglePlay = useCallback(() => {
    if (!track) return;
    setPlaying((on) => {
      const next = !on;
      if (next) claimAudio("store");
      return next;
    });
  }, [track]);

  const stopTrack = useCallback(() => {
    setPlaying(false);
    setLoop(null);
    setTrack(null);
    setStemPresetState("flat");
    pendingSeekRef.current = null;
    preserveRef.current = null;
  }, []);

  const setVolume = useCallback((next: number) => {
    setVolumeState(Math.min(1, Math.max(0, next)));
  }, []);

  const seek = useCallback(
    (time: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      const window = previewWindowFor(trackRef.current, duration);
      const clamped = clampSeekToPreviewWindow(time, window);
      if (audio.readyState >= 1 && duration > 0) {
        audio.currentTime = clamped;
        pendingSeekRef.current = null;
        return;
      }
      pendingSeekRef.current = clamped;
      showSeekToast("Audio metadata not ready yet");
    },
    [showSeekToast],
  );

  const loopSection = useCallback(
    (section: BeatSection) => {
      if (!track) return;
      setLoop(section);
      seek(section.start);
      claimAudio("store");
      setPlaying(true);
    },
    [track, seek],
  );

  const clearLoop = useCallback(() => setLoop(null), []);

  const addToCart = useCallback((beat: Beat, license: LicenseId, options?: { openCart?: boolean }) => {
    const priced = resolveBeatTierPriceForBuyer(
      {
        id: beat.id,
        priceBasic: beat.priceBasic,
        pricePremium: beat.pricePremium,
        priceExclusive: beat.priceExclusive,
        salePrice: beat.salePrice,
      },
      license,
      settingsRef.current,
      buyerPricesRef.current,
    );
    setItems((prev) => [
      ...prev.filter((item) => item.beatId !== beat.id),
      {
        beatId: beat.id,
        title: beat.title,
        gradient: beat.gradient,
        license,
        price: priced.amount,
      },
    ]);
    setLastAddedId(beat.id);
    window.setTimeout(() => setLastAddedId((current) => (current === beat.id ? null : current)), 2200);
    setLicenseBeat(null);
    if (options?.openCart !== false) setCartOpen(true);
  }, []);

  const removeFromCart = useCallback((beatId: string) => {
    setItems((prev) => prev.filter((item) => item.beatId !== beatId));
  }, []);

  const clearPromo = useCallback(() => setPromo(null), []);

  const openLicense = useCallback((beat: Beat) => setLicenseBeat(beat), []);
  const closeLicense = useCallback(() => setLicenseBeat(null), []);

  /** Drop Now Playing / cart / license sheet when a beat leaves the live catalog (hidden/deleted). */
  const setCatalogBeatsSafe = useCallback(
    (beats: Beat[]) => {
      setCatalogBeats(beats);
      const ids = new Set(beats.map((beat) => beat.id));
      setTrack((current) => {
        if (!current || ids.has(current.id)) return current;
        setPlaying(false);
        setLoop(null);
        setStemPresetState("flat");
        pendingSeekRef.current = null;
        preserveRef.current = null;
        return null;
      });
      setItems((prev) => prev.filter((item) => ids.has(item.beatId)));
      setLicenseBeat((current) => (current && !ids.has(current.id) ? null : current));
    },
    [],
  );

  const value = useMemo<StudioContextValue>(
    () => ({
      track,
      playing,
      volume,
      loop,
      stemPreset,
      setStemPreset,
      playTrack,
      togglePlay,
      stopTrack,
      setVolume,
      seek,
      loopSection,
      clearLoop,
      seekToast,
      audioRef,
      items,
      cartOpen,
      setCartOpen,
      mastering,
      setMastering,
      masterJobId,
      setMasterJobId,
      addToCart,
      removeFromCart,
      lastAddedId,
      promo,
      setPromo,
      clearPromo,
      licenseBeat,
      openLicense,
      closeLicense,
      catalogQuery,
      setCatalogQuery,
      catalogBeats,
      setCatalogBeats: setCatalogBeatsSafe,
      siteSettings,
      buyerCustomPrices,
    }),
    [
      track,
      playing,
      volume,
      loop,
      stemPreset,
      setStemPreset,
      playTrack,
      togglePlay,
      stopTrack,
      setVolume,
      seek,
      loopSection,
      clearLoop,
      seekToast,
      items,
      cartOpen,
      mastering,
      masterJobId,
      addToCart,
      removeFromCart,
      lastAddedId,
      promo,
      clearPromo,
      licenseBeat,
      openLicense,
      closeLicense,
      catalogQuery,
      catalogBeats,
      setCatalogBeatsSafe,
      buyerCustomPrices,
      siteSettings,
    ],
  );

  return (
    <StudioContext.Provider value={value}>
      {children}
      {pathname === "/newsletter" ? null : (
        <>
          <CartDrawer />
          <LicenseModal />
          <AudioDock />
        </>
      )}
      <audio
        ref={audioRef}
        preload="metadata"
        crossOrigin="anonymous"
        playsInline
        className="pointer-events-none absolute h-px w-px opacity-0"
      />
    </StudioContext.Provider>
  );
}
