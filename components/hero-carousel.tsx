"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { HeroScroll } from "@/components/hero-scroll";
import { StudioAbstract } from "@/components/studio-abstract";
import { PATREON_URL } from "@/lib/community";
import { cx, money } from "@/lib/format";
import { HOME_PODCAST_HREF, type HomePodcast } from "@/lib/home-podcast";
import { STUDIO_IMAGES } from "@/lib/studio-images";
import { addonPrice } from "@/lib/studio/config";
import { HeroPromoCallout } from "@/components/studio/promo-callouts";
import { useStudioConfig } from "@/components/studio/use-studio-config";

const AUTOPLAY_MS = 6000;
const SWIPE_PX = 48;

type HeroCta = {
  label: string;
  href: string;
  external?: boolean;
};

type HeroSlide = {
  id: string;
  kicker: string;
  heading: string;
  copy: string;
  copyMobile: string;
  image: string;
  primary: HeroCta;
  secondary?: HeroCta;
};

const BASE_SLIDES: HeroSlide[] = [
  {
    id: "video-editing",
    kicker: "VIDEO EDITING",
    heading: "Video Editing $225.00",
    copy: "Full assembly edit from your footage, synced to your mix. Clip packs also available ($25 each, 6 for $120, 20 for $350).",
    copyMobile: "Footage edit · clips from $25",
    image: "/images/hero/video-editing.jpg",
    primary: { label: "Book Me", href: "/book?tab=video" },
    secondary: { label: "View Clip Packs", href: "/book?tab=video" },
  },
  {
    id: "mix-master",
    kicker: "MIXING & MASTERING",
    heading: "Studio Mix & Master — From $75.00",
    copy: "Mastering Only $75.00, Vocal Mix $150.00, Full Mix Only $200.00, Full Mix + Master $275.00, 10-Track Album $2,000.00 (+$200/extra track). 3-Track & 5-Track packs available.",
    copyMobile: "Mastering Only $75 · 10-Track Album $2,000",
    image: "/images/hero/mix-master.jpg",
    primary: { label: "Book Studio", href: "/book?tab=mix" },
    secondary: { label: "Try $15 AI Master", href: "/book?tab=ai-master" },
  },
  {
    id: "beats",
    kicker: "BEATS & INSTRUMENTALS",
    heading: "Shop Beats — Starting at $39.99",
    copy: "Basic $39.99, Premium $129.99, Exclusive $750.00. Tagged ~45s previews, untagged files right after checkout.",
    copyMobile: "Basic $39.99 · Exclusive $750",
    image: "/images/hero/beats.jpg",
    primary: { label: "Shop beats", href: "/vault?tab=beats" },
    secondary: { label: "Browse Vault", href: "/vault?tab=vault" },
  },
  {
    id: "qa-community",
    kicker: "10K UNDERGROUND COMMUNITY",
    heading: "Q&As, Reactions & Watch Parties",
    copy: "You don't need a paid membership to join — Patreon has a free option too. Submit beats, movies, Q&As, and anon stories anytime.",
    copyMobile: "Free to join · submit anytime",
    image: "/images/hero/qa-community.jpg",
    primary: { label: "Ask a Q&A", href: "/qa" },
    secondary: { label: "Join Patreon Free", href: PATREON_URL, external: true },
  },
];

/** Podcast Editing joins the rotation after mix & master once live pricing loads. */
function heroSlides(podcast: HomePodcast | null): HeroSlide[] {
  if (!podcast) return BASE_SLIDES;
  const slide: HeroSlide = {
    id: "podcast-editing",
    kicker: "PODCAST EDITING",
    heading: `Podcast Editing — From ${money(podcast.from)}`,
    copy: podcast.summary,
    copyMobile: podcast.short,
    image: STUDIO_IMAGES.podcast,
    primary: { label: "Book Podcast Editing", href: HOME_PODCAST_HREF },
  };
  return [...BASE_SLIDES.slice(0, 2), slide, ...BASE_SLIDES.slice(2)];
}

function CtaLink({ cta: base, primary }: { cta: HeroCta; primary?: boolean }) {
  const ai = useStudioConfig().addons["ai-master"];
  const isAi = base.href === "/book?tab=ai-master";
  if (isAi && !ai.visible) return null;
  const cta = isAi ? { ...base, label: `Try $${addonPrice(ai)} AI Master` } : base;
  const className = primary
    ? "cta-sheen inline-flex min-h-11 items-center justify-center rounded-full bg-gradient-to-r from-[#9E1032] to-[#E11D2E] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(225,29,46,0.4)] transition hover:brightness-110 active:scale-[0.98] sm:px-6"
    : "glass-soft inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2.5 text-sm font-semibold text-[#F8FAFC] transition hover:text-white active:scale-[0.98] sm:px-5";

  if (cta.external) {
    return (
      <a href={cta.href} target="_blank" rel="noreferrer" className={className}>
        {primary ? <span className="cta-sheen-label">{cta.label}</span> : cta.label}
      </a>
    );
  }

  return (
    <Link href={cta.href} className={className}>
      {primary ? <span className="cta-sheen-label">{cta.label}</span> : cta.label}
    </Link>
  );
}

function HeroSlideMedia({
  src,
  active,
  reduce,
}: {
  src: string;
  active: boolean;
  reduce: boolean | null;
}) {
  const [failed, setFailed] = useState(false);
  const showPhoto = !failed;

  return (
    <div className={cx("hero-carousel-slide", active && "is-active")} aria-hidden={!active}>
      {showPhoto ? (
        // Decorative background; fallback graphic covers missing files.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          className={cx("hero-carousel-photo", active && !reduce && "is-kenburns")}
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="hero-carousel-fallback">
          <div className="hero-ambient-glow" aria-hidden="true" />
          <StudioAbstract />
        </div>
      )}
      <div className="hero-carousel-overlay" aria-hidden="true" />
    </div>
  );
}

/** Auto-rotating homepage hero: service slides, 6s cross-fade, dots, arrows, swipe. */
export function HeroCarousel({ podcast = null }: { podcast?: HomePodcast | null }) {
  const reduce = useReducedMotion();
  const slides = useMemo(() => heroSlides(podcast), [podcast]);
  const count = slides.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const slide = slides[index] ?? slides[0];

  const goTo = useCallback(
    (next: number) => {
      setIndex(((next % count) + count) % count);
    },
    [count],
  );

  const go = useCallback(
    (direction: -1 | 1) => {
      setIndex((current) => (current + direction + count) % count);
    },
    [count],
  );

  useEffect(() => {
    if (reduce || paused) return;
    const timer = window.setInterval(() => go(1), AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [go, paused, reduce, index]);

  return (
    <HeroScroll className="hero-carousel relative z-[1]" showStudio={false}>
      <div
        className="hero-carousel-stage"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setPaused(false);
          }
        }}
        onPointerDown={(event) => {
          if (event.pointerType === "mouse" && event.button !== 0) return;
          pointerStart.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={(event) => {
          const start = pointerStart.current;
          pointerStart.current = null;
          if (!start) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy)) return;
          go(dx < 0 ? 1 : -1);
        }}
        onPointerCancel={() => {
          pointerStart.current = null;
        }}
      >
        {slides.map((item, slideIndex) => (
          <HeroSlideMedia
            key={item.id}
            src={item.image}
            active={slideIndex === index}
            reduce={reduce}
          />
        ))}

        <button
          type="button"
          className="hero-carousel-arrow hero-carousel-arrow-prev"
          aria-label="Previous slide"
          onClick={() => go(-1)}
        >
          ‹
        </button>
        <button
          type="button"
          className="hero-carousel-arrow hero-carousel-arrow-next"
          aria-label="Next slide"
          onClick={() => go(1)}
        >
          ›
        </button>

        <div className="hero-copy relative mx-auto flex max-w-7xl flex-col justify-end px-12 py-8 sm:px-14 sm:py-14 lg:min-h-[inherit] lg:py-16">
          <p className="micro-label">{slide.kicker}</p>
          <h1 className="mt-1.5 max-w-4xl font-display text-[clamp(2rem,7vw,4.5rem)] leading-[0.92] font-bold tracking-[-0.04em] break-words text-white md:mt-3">
            {slide.heading}
          </h1>
          <p className="mt-1.5 max-w-xl truncate text-sm leading-6 text-[#E5E7EB] md:hidden">{slide.copyMobile}</p>
          <p className="mt-3 hidden max-w-xl text-sm leading-6 text-[#E5E7EB] md:mt-4 md:block md:max-w-2xl md:text-base md:leading-7">
            {slide.copy}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2.5 md:mt-7 md:gap-3">
            <CtaLink cta={slide.primary} primary />
            {slide.secondary ? <CtaLink cta={slide.secondary} /> : null}
          </div>
          <HeroPromoCallout className="mt-2 self-start md:mt-4" />
          <div className="hero-carousel-dots mt-2 flex items-center gap-2 md:mt-6" role="tablist" aria-label="Hero slides">
            {slides.map((item, slideIndex) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-label={`Show ${item.kicker}`}
                aria-selected={slideIndex === index}
                className={cx("hero-carousel-dot", slideIndex === index && "is-active")}
                onClick={() => goTo(slideIndex)}
              />
            ))}
          </div>
        </div>
      </div>
    </HeroScroll>
  );
}
