"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CLIP_PACKAGES, PACKAGES, VIDEO_PACKAGES } from "@/lib/catalog";
import {
  DISCORD_INVITE_URL,
  PATREON_URL,
} from "@/lib/community";
import { cx, money } from "@/lib/format";
import type { HomeCarouselItem, HomeHighlights, HomeTestimonial } from "@/lib/home-highlights";
import { HOME_PODCAST_HREF, type HomePodcast } from "@/lib/home-podcast";
import type { SiteSettings } from "@/lib/site-cms";
import { Reveal } from "@/components/reveal";
import { STUDIO_IMAGES, StudioPhotoBackdrop } from "@/components/studio-photo-backdrop";

const HOME_MOBILE_PILLS = [
  { href: "/vault", label: "Vault" },
  { href: "/book", label: "Book Me" },
  { href: "/react", label: "Reactions" },
  { href: "/merch", label: "Merch" },
  { href: "/members", label: "Community" },
  { href: "/contact", label: "Contact" },
] as const;

function HomeSeeAll({ href }: { href: string }) {
  return (
    <Link href={href} className="mt-3 inline-flex text-sm font-semibold text-[#E11D2E] md:hidden">
      See all →
    </Link>
  );
}

export function HomeMobilePills() {
  return (
    <nav
      className="relative z-[1] mx-auto max-w-7xl px-4 pt-3 md:hidden"
      aria-label="Homepage shortcuts"
    >
      <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {HOME_MOBILE_PILLS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="glass-soft inline-flex h-8 shrink-0 items-center rounded-full px-3 text-xs font-semibold text-white"
          >
            {item.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function HomeFeatureGrid({ settings, podcast = null }: { settings: SiteSettings; podcast?: HomePodcast | null }) {
  const video = VIDEO_PACKAGES.find((item) => item.id === "edit-grade");
  const mixFrom = PACKAGES[0]?.price ?? 75;
  const clipSingle = CLIP_PACKAGES[0]?.price ?? 25;
  const clipSix = CLIP_PACKAGES[1]?.price ?? 120;
  const clipTwenty = CLIP_PACKAGES[2]?.price ?? 350;
  return (
    <section className="editorial-section relative z-[1] mx-auto max-w-7xl px-4 pt-0" aria-labelledby="home-features-heading">
      <Reveal delayMs={30}>
        <p className="micro-label">What you can book</p>
        <h2 id="home-features-heading" className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
          {podcast ? "Beats, mixing, video, and podcast editing" : "Beats, mixing, and video editing"}
        </h2>
      </Reveal>
      <div
        className={cx(
          "mt-6 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 md:grid md:overflow-visible md:pb-0",
          podcast ? "md:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-3",
        )}
      >
        <Reveal delayMs={50} className="w-[82%] shrink-0 snap-start md:w-auto md:shrink">
          <Link href="/vault?tab=beats" className="studio-offer-card glass-hairline block h-full rounded-2xl p-5 transition hover:brightness-110">
            <StudioPhotoBackdrop src={STUDIO_IMAGES.beats} hoverZoom />
            <p className="micro-label">Beats</p>
            <h3 className="mt-2 font-display text-xl font-semibold text-white">Shop beats</h3>
            <p className="mt-2 hidden text-sm leading-6 text-[#94A3B8] md:block">
              Basic {money(settings.license_basic)} · Premium {money(settings.license_premium)} · Exclusive{" "}
              {money(settings.license_exclusive)}. Tagged ~45s previews, then untagged files after checkout.
            </p>
            <p className="mt-2 text-sm leading-6 text-[#94A3B8] md:hidden">
              Basic {money(settings.license_basic)} · Premium {money(settings.license_premium)} · Exclusive{" "}
              {money(settings.license_exclusive)}
            </p>
          </Link>
        </Reveal>
        <Reveal delayMs={80} className="w-[82%] shrink-0 snap-start md:w-auto md:shrink">
          <Link href="/book?tab=mix" className="studio-offer-card glass-hairline block h-full rounded-2xl p-5 transition hover:brightness-110">
            <StudioPhotoBackdrop src={STUDIO_IMAGES.mixMaster} hoverZoom />
            <p className="micro-label">Mixing / Mastering</p>
            <h3 className="mt-2 font-display text-xl font-semibold text-white">From {money(mixFrom)}</h3>
            <p className="mt-2 hidden text-sm leading-6 text-[#94A3B8] md:block">
              Mastering Only {money(PACKAGES.find((item) => item.id === "stereo")?.price ?? 75)}, Vocal Mix{" "}
              {money(PACKAGES.find((item) => item.id === "vocal")?.price ?? 150)}, Full Mix Only{" "}
              {money(PACKAGES.find((item) => item.id === "full-mix")?.price ?? 200)}, Full Mix + Master{" "}
              {money(PACKAGES.find((item) => item.id === "stem")?.price ?? 275)}, 10-Track Album{" "}
              {money(PACKAGES.find((item) => item.id === "album")?.price ?? 2000)} (+$200/extra track). 3-Track &amp; 5-Track packs available.
            </p>
            <p className="mt-2 text-sm leading-6 text-[#94A3B8] md:hidden">
              Mastering Only {money(PACKAGES.find((item) => item.id === "stereo")?.price ?? 75)} · 10-Track Album{" "}
              {money(PACKAGES.find((item) => item.id === "album")?.price ?? 2000)} · 3-Track &amp; 5-Track packs
            </p>
          </Link>
        </Reveal>
        <Reveal delayMs={110} className="w-[82%] shrink-0 snap-start md:w-auto md:shrink">
          <Link href="/book?tab=video" className="studio-offer-card glass-hairline block h-full rounded-2xl p-5 transition hover:brightness-110">
            <StudioPhotoBackdrop src={STUDIO_IMAGES.videoEditing} hoverZoom />
            <p className="micro-label">Video Editing</p>
            <h3 className="mt-2 font-display text-xl font-semibold text-white">
              {money(clipSingle)} · 6 for {money(clipSix)} · 20 for {money(clipTwenty)}
            </h3>
            <p className="mt-2 hidden text-sm leading-6 text-[#94A3B8] md:block">
              Single clips at {money(clipSingle)}, six for {money(clipSix)}, twenty for {money(clipTwenty)}. Video Editing is{" "}
              {money(video?.price ?? 225)}.
            </p>
            <p className="mt-2 text-sm leading-6 text-[#94A3B8] md:hidden">
              Video Editing {money(video?.price ?? 225)}
            </p>
          </Link>
        </Reveal>
        {podcast ? (
          <Reveal delayMs={140} className="w-[82%] shrink-0 snap-start md:w-auto md:shrink">
            <Link href={HOME_PODCAST_HREF} className="studio-offer-card glass-hairline block h-full rounded-2xl p-5 transition hover:brightness-110">
              <StudioPhotoBackdrop src={STUDIO_IMAGES.podcast} hoverZoom />
              <p className="micro-label">Podcast Editing</p>
              <h3 className="mt-2 font-display text-xl font-semibold text-white">From {money(podcast.from)}</h3>
              <p className="mt-2 hidden text-sm leading-6 text-[#94A3B8] md:block">{podcast.summary}</p>
              <p className="mt-2 text-sm leading-6 text-[#94A3B8] md:hidden">{podcast.short}</p>
            </Link>
          </Reveal>
        ) : null}
      </div>
    </section>
  );
}

function studioOfferImage(item: HomeCarouselItem): string | null {
  const title = item.title.toLowerCase();
  if (item.id.includes("edit-grade") || title.includes("video editing")) return STUDIO_IMAGES.videoEditing;
  if (item.href.includes("tab=video") && item.kind === "service") return STUDIO_IMAGES.videoEditing;
  if ((item.href === "/book" || item.href === "/book?tab=mix") && item.kind === "service") {
    return STUDIO_IMAGES.mixMaster;
  }
  if (item.id === "service-beats" || (item.kind === "service" && (item.href === "/beats" || item.href.startsWith("/vault")))) return STUDIO_IMAGES.beats;
  if (title.includes("mix") || title.includes("master")) return STUDIO_IMAGES.mixMaster;
  return null;
}

function offerImageCandidates(item: HomeCarouselItem): string[] {
  const studio = studioOfferImage(item);
  if (item.imageUrl && studio) return [item.imageUrl, studio];
  if (item.imageUrl) return [item.imageUrl];
  return studio ? [studio] : [];
}

function OfferCardMedia({ item }: { item: HomeCarouselItem }) {
  const candidates = offerImageCandidates(item);
  const [srcIndex, setSrcIndex] = useState(0);
  const src = candidates[srcIndex];

  if (!src) {
    return (
      <div className="offer-card-fallback grid h-full place-items-center px-4 text-center text-xs font-semibold tracking-[0.16em] text-[#E5E7EB] uppercase">
        {item.kind === "service" ? "Studio rate" : item.kind}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      className="offer-card-photo h-full w-full object-cover"
      onError={() => setSrcIndex((current) => current + 1)}
    />
  );
}

export function HomeCarousel({ items }: { items: HomeCarouselItem[] }) {
  const scroller = useRef<HTMLDivElement | null>(null);
  const cards = items.length ? items : [];
  if (!cards.length) return null;

  function scrollByCard(direction: -1 | 1) {
    const node = scroller.current;
    if (!node) return;
    const width = Math.min(320, node.clientWidth * 0.8);
    node.scrollBy({ left: direction * width, behavior: "smooth" });
  }

  return (
    <section className="editorial-section relative mx-auto max-w-7xl overflow-hidden px-4 pt-0" aria-labelledby="home-carousel-heading">
      <StudioPhotoBackdrop src={STUDIO_IMAGES.studioOverview} fadeOnScroll parallax />
      <div className="relative z-[1] flex items-end justify-between gap-3">
        <div>
          <p className="micro-label">On the floor</p>
          <h2 id="home-carousel-heading" className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
            Recent work and live offers
          </h2>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="glass-soft grid h-10 w-10 place-items-center rounded-full text-white"
            aria-label="Previous"
            onClick={() => scrollByCard(-1)}
          >
            ‹
          </button>
          <button
            type="button"
            className="glass-soft grid h-10 w-10 place-items-center rounded-full text-white"
            aria-label="Next"
            onClick={() => scrollByCard(1)}
          >
            ›
          </button>
        </div>
      </div>
      <div
        ref={scroller}
        className="relative z-[1] mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {cards.map((item) => (
          <Link
            key={item.id}
            href={item.href}
            className="offer-card studio-offer-card glass-soft w-[82%] shrink-0 snap-start overflow-hidden rounded-2xl md:w-[min(18.5rem,82vw)]"
          >
            {(() => {
              const studioSrc = studioOfferImage(item);
              return studioSrc ? <StudioPhotoBackdrop src={studioSrc} hoverZoom /> : null;
            })()}
            <div className="offer-card-media relative z-[1] aspect-[16/10] bg-black/40">
              <OfferCardMedia item={item} />
            </div>
            <div className="relative z-[1] p-4">
              <p className="truncate text-sm font-semibold text-white">{item.title}</p>
              <p className="mt-1 line-clamp-1 text-xs leading-5 text-[#94A3B8] md:line-clamp-2">{item.subtitle}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function HomeStatsAndQuotes({
  highlights,
}: {
  highlights: HomeHighlights;
}) {
  const stats = [
    { label: "Published beats", value: highlights.stats.beats },
    { label: "Packs & vault", value: highlights.stats.packs },
    { label: "Featured previews", value: highlights.stats.previews },
    { label: "Public reactions", value: highlights.stats.publicReactions },
    { label: "Active FAQs", value: highlights.stats.faqs },
    { label: "Bookable packages", value: highlights.stats.packages },
  ];
  const live = stats.some((item) => item.value > 0);

  return (
    <section className="editorial-section mx-auto max-w-7xl px-4 pt-0" aria-labelledby="home-stats-heading">
      <Reveal delayMs={30}>
        <p className="micro-label">Studio pulse</p>
        <h2 id="home-stats-heading" className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
          Live counts and public notes
        </h2>
        <p className="mt-2 hidden max-w-2xl text-sm leading-6 text-[#94A3B8] md:block">
          Counts come from the published catalog and public community rows. Quotes appear only when a public reaction, answered
          Q&amp;A, or video case note has real copy.
        </p>
        <p className="mt-2 text-sm leading-6 text-[#94A3B8] md:hidden">Live catalog and community counts.</p>
        <HomeSeeAll href="/react" />
      </Reveal>
      <ul className="mt-6 grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6">
        {stats.map((item) => (
          <li key={item.label} className="glass-soft rounded-2xl p-4">
            <p className="font-display text-2xl font-bold text-white tabular-nums">{live ? item.value : "—"}</p>
            <p className="mt-1 text-[11px] leading-4 text-[#94A3B8]">{item.label}</p>
          </li>
        ))}
      </ul>
      {highlights.testimonials.length ? (
        <ul className="mt-6 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {highlights.testimonials.map((item: HomeTestimonial) => (
            <li key={item.id} className="glass-hairline rounded-2xl p-5">
              <p className="text-sm leading-6 text-[#E5E7EB]">“{item.quote}”</p>
              <p className="mt-3 text-xs font-semibold tracking-[0.12em] text-[#94A3B8] uppercase">
                {item.name}
                <span className="mx-2 text-white/20">·</span>
                {item.source === "reaction" ? "Public reaction" : item.source === "qa" ? "Q&A" : "Case note"}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-sm text-[#94A3B8]">
          No public testimonials are published yet. Reactions stay private unless the artist opts in on{" "}
          <Link href="/react" className="text-[#E11D2E] hover:underline">
            Reactions
          </Link>
          .
        </p>
      )}
    </section>
  );
}

export function HomeCta({ hasPodcast = false }: { hasPodcast?: boolean }) {
  const copy = `${hasPodcast ? "Mix & master, video editing, and podcast editing" : "Mix & master, video clips, and video editing"} at flat rates. Book with a 50% deposit or full payment.`;
  return (
    <section className="editorial-section mx-auto max-w-7xl px-4 pt-0" aria-labelledby="home-cta-heading">
      <div className="glass-hairline rounded-2xl p-6 sm:p-8">
        <p className="micro-label">Next step</p>
        <h2 id="home-cta-heading" className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
          Book the session, or hang in the community
        </h2>
        <p className="mt-2 hidden max-w-2xl text-sm leading-6 text-[#94A3B8] md:block">
          {copy}
        </p>
        <p className="mt-2 hidden max-w-2xl text-sm leading-6 text-[#94A3B8] md:block">
          You don&apos;t need a paid membership to join or participate — Patreon has a free option too.
        </p>
        <p className="mt-2 text-sm leading-6 text-[#94A3B8] md:hidden">{copy}</p>
        <HomeSeeAll href="/book" />
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link
            href="/book"
            className="cta-sheen inline-flex min-h-11 items-center justify-center rounded-full bg-gradient-to-r from-[#9E1032] to-[#E11D2E] px-5 py-2.5 text-sm font-semibold text-white"
          >
            <span className="cta-sheen-label">Book Me</span>
          </Link>
          <a
            href={PATREON_URL}
            target="_blank"
            rel="noreferrer"
            className="glass-soft inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold text-white"
          >
            Join Patreon Free
          </a>
          <a
            href={DISCORD_INVITE_URL}
            target="_blank"
            rel="noreferrer"
            className="glass-soft inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold text-white"
          >
            Discord
          </a>
        </div>
      </div>
    </section>
  );
}

