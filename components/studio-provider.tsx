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
import { resolveBeatTierPrice } from "@/lib/pricing";
import type { AppliedPromo } from "@/lib/promo";
import { DEFAULT_SITE_SETTINGS, type SiteSettings } from "@/lib/site-cms";
import type { Beat, BeatSection, CartItem, LicenseId } from "@/lib/types";
import { AudioDock } from "@/components/audio-dock";
import { CartDrawer } from "@/components/cart-drawer";
import { ExitIntent } from "@/components/exit-intent";
import { LicenseModal } from "@/components/license-modal";

type StudioContextValue = {
  track: Beat | null;
  playing: boolean;
  volume: number;
  loop: BeatSection | null;
  playTrack: (beat: Beat) => void;
  togglePlay: () => void;
  stopTrack: () => void;
  setVolume: (volume: number) => void;
  seek: (time: number) => void;
  loopSection: (section: BeatSection) => void;
  clearLoop: () => void;
  audioRef: RefObject<HTMLAudioElement | null>;
  items: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  mastering: boolean;
  setMastering: (on: boolean) => void;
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
};

const StudioContext = createContext<StudioContextValue | null>(null);

export function useStudio() {
  const value = useContext(StudioContext);
  if (!value) throw new Error("useStudio must be used within StudioProvider");
  return value;
}

export function StudioProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pathname = usePathname();
  const [route, setRoute] = useState(pathname);
  const [track, setTrack] = useState<Beat | null>(null);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolumeState] = useState(0.85);
  const [loop, setLoop] = useState<BeatSection | null>(null);
  const [items, setItems] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [mastering, setMastering] = useState(false);
  const [licenseBeat, setLicenseBeat] = useState<Beat | null>(null);
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogBeats, setCatalogBeats] = useState<Beat[]>([]);
  const [promo, setPromo] = useState<AppliedPromo | null>(null);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const settingsRef = useRef(siteSettings);
  settingsRef.current = siteSettings;

  if (route !== pathname) {
    setRoute(pathname);
    setCartOpen(false);
    setLicenseBeat(null);
  }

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

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!track) {
      audio.pause();
      audio.removeAttribute("src");
      delete audio.dataset.track;
      return;
    }

    const src = (track.audio || "").trim();
    if (!src || src.startsWith("/audio/")) {
      setPlaying(false);
      return;
    }

    if (audio.dataset.track !== track.id || audio.getAttribute("src") !== src) {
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

  const playTrack = useCallback((beat: Beat) => {
    if (track?.id === beat.id) {
      setPlaying((on) => {
        const next = !on;
        if (next) claimAudio("store");
        return next;
      });
      return;
    }
    setLoop(null);
    setTrack(beat);
    claimAudio("store");
    setPlaying(true);
  }, [track]);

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
  }, []);

  const setVolume = useCallback((next: number) => {
    setVolumeState(Math.min(1, Math.max(0, next)));
  }, []);

  const seek = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = time;
  }, []);

  const loopSection = useCallback(
    (section: BeatSection) => {
      if (!track) return;
      setLoop(section);
      const audio = audioRef.current;
      if (audio && audio.dataset.track === track.id) audio.currentTime = section.start;
      claimAudio("store");
      setPlaying(true);
    },
    [track],
  );

  const clearLoop = useCallback(() => setLoop(null), []);

  const addToCart = useCallback((beat: Beat, license: LicenseId, options?: { openCart?: boolean }) => {
    const priced = resolveBeatTierPrice(
      {
        id: beat.id,
        priceBasic: beat.priceBasic,
        pricePremium: beat.pricePremium,
        priceExclusive: beat.priceExclusive,
        salePrice: beat.salePrice,
      },
      license,
      settingsRef.current,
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

  const value = useMemo<StudioContextValue>(
    () => ({
      track,
      playing,
      volume,
      loop,
      playTrack,
      togglePlay,
      stopTrack,
      setVolume,
      seek,
      loopSection,
      clearLoop,
      audioRef,
      items,
      cartOpen,
      setCartOpen,
      mastering,
      setMastering,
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
      setCatalogBeats,
      siteSettings,
    }),
    [
      track,
      playing,
      volume,
      loop,
      playTrack,
      togglePlay,
      stopTrack,
      setVolume,
      seek,
      loopSection,
      clearLoop,
      items,
      cartOpen,
      mastering,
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
      siteSettings,
    ],
  );

  return (
    <StudioContext.Provider value={value}>
      {children}
      <CartDrawer />
      <LicenseModal />
      <ExitIntent />
      <AudioDock />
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
