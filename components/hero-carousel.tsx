"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { HeroScroll } from "@/components/hero-scroll";
import { StudioAbstract } from "@/components/studio-abstract";
import { PATREON_URL } from "@/lib/community";
import { cx } from "@/lib/format";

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
  secondary: HeroCta;
};

const SLIDES: HeroSlide[] = [
  {
    id: "video-editing",
    kicker: "VIDEO EDITING",
    heading: "Video Editing $225.00",
    copy: "Full assembly edit from your footage, synced to your mix. Clip packs also available ($14 each, 6 for $60, 20 for $200).",
    copyMobile: "Assembly edit from your footage · clips from $14",
    image: "/images/hero/video-editing.jpg",
    primary: { label: "Book Me", href: "/book?tab=video" },
    secondary: { label: "View Clip Packs", href: "/book?tab=video" },
  },
  {
    id: "mix-master",
    kicker: "MIXING & MASTERING",
    heading: "Studio Mix & Master — From $65.00",
    copy: "Mastering $65.00, Vocal Mix $125.00, Full Mix+Master $225.00 — clear flat rates, stems when you need them.",
    copyMobile: "Master $65 · Vocal Mix $125 · Mix+Master $225",
    image: "/images/hero/mix-master.jpg",
    primary: { label: "Book Studio", href: "/book" },
    secondary: { label: "Try $5 AI Master", href: "/book" },
  },
  {
    id: "beats",
    kicker: "BEATS & INSTRUMENTALS",
    heading: "Shop Beats — Starting at $39.99",
    copy: "Basic $39.99, Premium $129.99, Exclusive $750.00. Tagged ~45s previews, untagged files right after checkout.",
    copyMobile: "Basic $39.99 · Premium $129.99 · Exclusive $750",
    image: "/images/hero/beats.jpg",
    primary: { label: "Shop beats", href: "/beats" },
    secondary: { label: "Browse Vault", href: "/vault" },
  },
  {
    id: "qa-community",
    kicker: "10K UNDERGROUND COMMUNITY",
    heading: "Q&As, Reactions & Watch Parties",
    copy: "You don't need a paid membership to join — Patreon has a free option too. Submit beats, movies, Q&As, and anon stories anytime.",
    copyMobile: "Free to join · submit beats, movies, Q&As anytime",
    image: "/images/hero/qa-community.jpg",
    primary: { label: "Ask a Q&A", href: "/qa" },
    secondary: { label: "Join Patreon Free", href: PATREON_URL, external: true },
  },
];

function CtaLink({ cta, primary }: { cta: HeroCta; primary?: boolean }) {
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

/** Auto-rotating homepage hero: 4 service slides, 6s cross-fade, dots, arrows, swipe. */
export function HeroCarousel() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const slide = SLIDES[index] ?? SLIDES[0];

  const goTo = useCallback((next: number) => {
    const count = SLIDES.length;
    setIndex(((next % count) + count) % count);
  }, []);

  const go = useCallback(
    (direction: -1 | 1) => {
      setIndex((current) => (current + direction + SLIDES.length) % SLIDES.length);
    },
    [],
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
        {SLIDES.map((item, slideIndex) => (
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
          <h1 className="mt-2.5 max-w-4xl font-display text-[clamp(2rem,7vw,4.5rem)] leading-[0.92] font-bold tracking-[-0.04em] break-words text-white sm:mt-3">
            {slide.heading}
          </h1>
          <p className="mt-2 max-w-xl truncate text-sm leading-6 text-[#E5E7EB] md:hidden">{slide.copyMobile}</p>
          <p className="mt-3 hidden max-w-xl text-sm leading-6 text-[#E5E7EB] md:mt-4 md:block md:max-w-2xl md:text-base md:leading-7">
            {slide.copy}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2.5 md:mt-7 md:gap-3">
            <CtaLink cta={slide.primary} primary />
            <CtaLink cta={slide.secondary} />
          </div>
          <div className="hero-carousel-dots mt-3 flex items-center gap-2 md:mt-6" role="tablist" aria-label="Hero slides">
            {SLIDES.map((item, slideIndex) => (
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
