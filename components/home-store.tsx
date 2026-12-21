"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BRAND_NAME, CLIP_PACKAGES, LICENSES, PACKAGES, licenseById } from "@/lib/catalog";
import { formatPublishDate } from "@/lib/rights";
import { discountFromPromo } from "@/lib/promo";
import { cx, money } from "@/lib/format";
import type { Beat, StorefrontPack, StorefrontPhoto } from "@/lib/types";
import { CoverArt } from "@/components/cover-art";
import { HeroScroll } from "@/components/hero-scroll";
import { LicenseComparison } from "@/components/license-comparison";
import { PromoCodeField } from "@/components/promo-code-field";
import { Reveal } from "@/components/reveal";
import { useStudio } from "@/components/studio-provider";
import { ghostButton, playButton, primaryButton } from "@/components/ui";
import {
  DEFAULT_FAQS,
  DEFAULT_SITE_SECTIONS,
  DEFAULT_SITE_SETTINGS,
  type SiteSection,
  type SiteSettings,
} from "@/lib/site-cms";

type FaqItem = { id: string; q: string; a: string };

const FALLBACK_FAQS: FaqItem[] = DEFAULT_FAQS.map((faq, index) => ({
  id: `fallback-${index}`,
  q: faq.question,
  a: faq.answer,
}));

export function HomeStore() {
  const {
    track,
    playing,
    playTrack,
    openLicense,
    items,
    removeFromCart,
    catalogQuery,
    setCatalogQuery,
    setCartOpen,
    lastAddedId,
    promo,
    setCatalogBeats,
  } = useStudio();
  const [genre, setGenre] = useState("All");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [catalog, setCatalog] = useState<Beat[]>([]);
  const [packs, setPacks] = useState<StorefrontPack[]>([]);
  const [photos, setPhotos] = useState<StorefrontPhoto[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [faqs, setFaqs] = useState<FaqItem[]>(FALLBACK_FAQS);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [sections, setSections] = useState<SiteSection[]>(DEFAULT_SITE_SECTIONS);
  const basic = { ...LICENSES[0], price: settings.license_basic };
  const premium = { ...LICENSES[1], price: settings.license_premium };
  const exclusive = { ...LICENSES[2], price: settings.license_exclusive };

  function sectionVisible(id: string) {
    const row = sections.find((section) => section.id === id);
    return row ? row.is_visible : true;
  }

  useEffect(() => {
    let active = true;
    fetch("/api/catalog", { cache: "no-store" })
      .then((res) => res.json())
      .then(
        (data: {
          ok?: boolean;
          beats?: Beat[];
          packs?: StorefrontPack[];
          photos?: StorefrontPhoto[];
        }) => {
          if (!active) return;
          const beats = data.beats ?? [];
          setCatalog(beats);
          setCatalogBeats(beats);
          setPacks(data.packs ?? []);
          setPhotos(data.photos ?? []);
          setCatalogLoaded(true);
        },
      )
      .catch(() => {
        if (!active) return;
        setCatalog([]);
        setCatalogBeats([]);
        setCatalogLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [setCatalogBeats]);

  useEffect(() => {
    let active = true;
    fetch("/api/site/content")
      .then((response) => response.json())
      .then((data: {
        ok?: boolean;
        faqs?: Array<{ id: string; question: string; answer: string }>;
        settings?: SiteSettings;
        sections?: SiteSection[];
      }) => {
        if (!active || !data?.ok) return;
        if (data.settings) setSettings(data.settings);
        if (data.sections?.length) setSections(data.sections);
        if (data.faqs?.length) {
          setFaqs(data.faqs.map((faq) => ({ id: faq.id, q: faq.question, a: faq.answer })));
        }
      })
      .catch(() => {
        /* keep static fallbacks */
      });
    return () => {
      active = false;
    };
  }, []);

  const genres = useMemo(() => {
    const set = new Set(catalog.map((beat) => beat.genre).filter(Boolean));
    return ["All", ...set];
  }, [catalog]);

  const results = useMemo(() => {
    const needle = catalogQuery.trim().toLowerCase();
    return catalog.filter((beat) => {
      if (genre !== "All" && beat.genre !== genre) return false;
      if (!needle) return true;
      const haystack = [beat.title, beat.style, beat.genre, beat.mood, beat.key, ...beat.tags].join(" ").toLowerCase();
      return haystack.includes(needle);
    });
  }, [catalog, catalogQuery, genre]);

  const featured = catalog.slice(0, 3);

  return (
    <div>
      <div className="relative z-30 border-b border-white/[0.08] bg-[#07070b]/45 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-3 py-2 md:px-4">
          <CollectionPill href="/" active>
            Beats Catalog
          </CollectionPill>
          <CollectionPill href="/book">Book Me</CollectionPill>
        </div>
      </div>

      {sectionVisible("hero") ? (
      <HeroScroll className="relative overflow-hidden border-b border-white/[0.08]">
        <div className="ambient-red absolute inset-0" aria-hidden="true" />
        <div
          className="hero-scroll-layer pointer-events-none absolute inset-x-0 bottom-0 hidden h-[48%] px-2 sm:block sm:px-8"
          aria-hidden="true"
        >
          <div className="hero-wave mx-auto max-w-5xl">
            {Array.from({ length: 18 }, (_, index) => (
              <span
                key={index}
                style={{
                  height: `${28 + ((index * 37) % 72)}%`,
                  animationDelay: `${(index % 9) * 0.18}s`,
                }}
              />
            ))}
          </div>
        </div>
        <div className="hero-copy relative mx-auto flex max-w-7xl flex-col justify-end px-4 py-8 sm:px-6 sm:py-14 lg:min-h-[inherit] lg:py-16">
          <p className="micro-label">Leases · Mix &amp; Master · Remote Clips</p>
          <h1 className="mt-2.5 max-w-4xl font-display text-[clamp(2rem,7vw,4.5rem)] leading-[0.92] font-bold tracking-[-0.04em] break-words text-white sm:mt-3">
            {settings.hero_headline || BRAND_NAME}
          </h1>
          <p className="mt-3 max-w-md text-sm leading-6 text-[#CBD5E1] sm:mt-4 sm:max-w-lg sm:text-base sm:leading-7">
            {settings.hero_subheadline}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2.5 sm:mt-7 sm:gap-3">
            <Link
              href="/book"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-gradient-to-r from-[#9E1032] to-[#E11D2E] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(225,29,46,0.4)] transition hover:brightness-110 active:scale-[0.98] sm:px-6"
            >
              Book Me
            </Link>
            <a
              href="#catalog"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/15 bg-[#0D0D0D]/85 px-4 py-2.5 text-sm font-semibold text-[#F8FAFC] backdrop-blur-xl transition hover:border-[#E11D2E]/50 hover:text-[#E11D2E] sm:px-5"
            >
              {settings.hero_cta || "Shop leases"}
            </a>
          </div>
          <p className="mt-4 max-w-2xl text-[11px] leading-5 text-[#94A3B8] sm:mt-5 sm:text-xs sm:leading-6">
            <span className="font-semibold text-[#E5E7EB]">Leases</span> Basic {money(basic.price)} · Premium{" "}
            {money(premium.price)} · Exclusive {money(exclusive.price)}
            <span className="mx-2 text-white/20" aria-hidden="true">
              |
            </span>
            <span className="font-semibold text-[#E5E7EB]">Book Me</span> Mix from{" "}
            {money(PACKAGES[0]?.price ?? 50)} · Clips from {money(CLIP_PACKAGES[0]?.price ?? 10)}
          </p>
        </div>
      </HeroScroll>
      ) : null}

      {sectionVisible("catalog") ? (
        <div className="editorial-section ambient-red relative">
          <Reveal delayMs={40}>
            <LicenseComparison
              prices={{
                basic: basic.price,
                premium: premium.price,
                exclusive: exclusive.price,
              }}
            />
          </Reveal>
        </div>
      ) : null}

      {sectionVisible("catalog") ? (
      <section id="catalog" className="editorial-section mx-auto max-w-7xl scroll-mt-24 px-4 pt-0">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <Reveal delayMs={60}>
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="micro-label">Catalog</p>
                  <h2 className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
                    Build your order
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-[#94A3B8]">
                    Pick Basic, Premium, or Exclusive — then filter the rack and add beats.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <PriceChip label="Basic" price={basic.price} />
                  <PriceChip label="Premium" price={premium.price} />
                  <PriceChip label="Exclusive" price={exclusive.price} />
                  <a href="#compare-licenses" className="text-[#E11D2E] hover:underline">
                    Compare
                  </a>
                </div>
              </div>
            </Reveal>

            <input
              value={catalogQuery}
              onChange={(event) => setCatalogQuery(event.target.value)}
              placeholder="Search titles, tags, moods, or keys"
              className="mb-3 h-11 w-full rounded-xl border border-line bg-canvas px-3 text-sm outline-none focus:border-gold"
            />

            <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
              {genres.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setGenre(item)}
                  className={cx(
                    "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                    genre === item
                      ? "border-gold bg-gold text-white"
                      : "border-line bg-panel text-secondary hover:text-foreground",
                  )}
                >
                  {item}
                </button>
              ))}
            </div>

            {catalogLoaded && results.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-[#0f0f13]/88 px-4 py-10 text-center backdrop-blur-xl">
                <p className="font-display text-lg font-semibold text-foreground">No published beats yet</p>
                <p className="mx-auto mt-2 max-w-md text-sm text-secondary">
                  When the owner publishes beats from the Upload Center, they appear here with real R2 audio and cover art.
                </p>
              </div>
            ) : null}

            <ul className="space-y-3 md:hidden">
              {results.map((beat) => {
                const active = track?.id === beat.id;
                const inCart = items.some((item) => item.beatId === beat.id);
                const justAdded = lastAddedId === beat.id;
                return (
                  <li key={beat.id} className={cx("editorial-card rounded-2xl border bg-[#0D0D0D]/92 p-4 backdrop-blur-xl", active ? "border-[#E11D2E]/60 shadow-[0_0_24px_rgba(225,29,46,0.22)]" : "border-white/[0.1]")}>
                    <div className="flex gap-3">
                      <CoverArt title={beat.title} gradient={beat.gradient} coverUrl={beat.coverUrl} className="h-14 w-14 shrink-0 rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-foreground">{beat.title}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          {beat.bpm} BPM · {beat.key} · {beat.genre}
                        </p>
                        <p className="mt-1 text-[11px] text-muted">
                          First published {formatPublishDate(beat.publishedAt)}
                        </p>
                        {justAdded ? (
                          <p className="mt-1 text-[11px] font-semibold text-gold">Added to cart ✓</p>
                        ) : inCart ? (
                          <p className="mt-1 text-[11px] font-semibold text-gold">In cart</p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => playTrack(beat)}
                        aria-label={active && playing ? `Pause ${beat.title}` : `Play ${beat.title}`}
                        className={cx(playButton, "h-9 w-9 shrink-0")}
                      >
                        {active && playing ? "II" : "▶"}
                      </button>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-gold">{money(basic.price)}</span>
                      <button
                        type="button"
                        className={cx(primaryButton, "h-9 px-3")}
                        onClick={() => openLicense(beat)}
                      >
                        {inCart ? "Update cart" : "Add to cart"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className={cx("hidden overflow-x-auto rounded-2xl border border-white/12 bg-[#0f0f13]/88 backdrop-blur-xl md:block", results.length === 0 && "md:hidden")}>
              <table className="min-w-full border-collapse text-left text-sm">
                <thead className="border-b border-line-soft text-xs tracking-wide text-muted uppercase">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Play</th>
                    <th className="min-w-[10rem] px-3 py-2 font-semibold">Title</th>
                    <th className="hidden px-3 py-2 font-semibold lg:table-cell">Published</th>
                    <th className="px-3 py-2 font-semibold">BPM</th>
                    <th className="px-3 py-2 font-semibold">Key</th>
                    <th className="px-3 py-2 font-semibold text-right">Cart</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((beat) => {
                    const active = track?.id === beat.id;
                    const inCart = items.some((item) => item.beatId === beat.id);
                    const justAdded = lastAddedId === beat.id;
                    return (
                      <tr key={beat.id} className={cx("border-b border-line-soft last:border-b-0 hover:bg-row-hover", active && "bg-row-hover")}>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <CoverArt title={beat.title} gradient={beat.gradient} coverUrl={beat.coverUrl} className="h-11 w-11 rounded-xl" />
                            <button
                              type="button"
                              onClick={() => playTrack(beat)}
                              aria-label={active && playing ? `Pause ${beat.title}` : `Play ${beat.title}`}
                              className={cx(playButton, "h-8 w-8")}
                            >
                              {active && playing ? "II" : "▶"}
                            </button>
                          </div>
                        </td>
                        <td className="min-w-0 px-3 py-2">
                          <p className="font-semibold text-foreground">{beat.title}</p>
                          <p className="text-xs text-muted">
                            {beat.genre} · {beat.tags.slice(0, 2).join(" · ")}
                          </p>
                          {justAdded ? (
                            <p className="mt-1 text-[11px] font-semibold text-gold">Added to cart ✓</p>
                          ) : inCart ? (
                            <p className="mt-1 text-[11px] font-semibold text-gold">In cart</p>
                          ) : null}
                        </td>
                        <td className="hidden px-3 py-2 text-xs text-secondary lg:table-cell">
                          {formatPublishDate(beat.publishedAt)}
                        </td>
                        <td className="px-3 py-2 text-secondary">{beat.bpm}</td>
                        <td className="px-3 py-2 text-secondary">{beat.key}</td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <span className="text-sm font-semibold text-gold">{money(basic.price)}</span>
                            <button
                              type="button"
                              className={cx(primaryButton, "h-8 shrink-0 px-3")}
                              onClick={() => openLicense(beat)}
                            >
                              {inCart ? "Update cart" : "Add to cart"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <aside className="h-fit min-w-0 rounded-2xl border border-white/12 bg-[#0f0f13]/88 p-5 backdrop-blur-xl lg:sticky lg:top-20">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-xl font-semibold text-foreground">Your cart</h3>
              <button type="button" className="text-xs font-semibold text-gold hover:underline" onClick={() => setCartOpen(true)}>
                Open drawer
              </button>
            </div>
            {items.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-line bg-canvas p-5 text-center">
                <div className="mx-auto mb-3 flex -space-x-3">
                  {featured.map((beat) => (
                    <CoverArt
                      key={beat.id}
                      title={beat.title}
                      gradient={beat.gradient}
                      coverUrl={beat.coverUrl}
                      className="h-12 w-12 rounded-xl border border-line"
                    />
                  ))}
                </div>
                <p className="text-sm text-muted">
                  {catalogLoaded && catalog.length === 0
                    ? "No published beats in the catalog yet."
                    : "Your cart is empty. Use Add to cart on a beat row."}
                </p>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {items.map((item) => {
                  const license = licenseById(item.license);
                  return (
                    <li key={item.beatId} className="flex gap-3 rounded-xl border border-line bg-canvas p-3">
                      <CoverArt title={item.title} gradient={item.gradient} className="h-12 w-12 rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">{item.title}</p>
                        <p className="text-xs text-muted">{license.name}</p>
                        <p className="text-sm font-semibold text-gold">{money(item.price)}</p>
                      </div>
                      <button type="button" className="text-xs text-muted hover:text-studio" onClick={() => removeFromCart(item.beatId)}>
                        Remove
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {(() => {
              const sideSubtotal = items.reduce((sum, item) => sum + item.price, 0);
              const sideDiscount = discountFromPromo(sideSubtotal, promo);
              const sideTotal = Math.max(0, sideSubtotal - sideDiscount);
              return (
                <div className="mt-4 space-y-3">
                  <PromoCodeField subtotal={sideSubtotal} />
                  {items.length > 0 ? (
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between text-secondary">
                        <span>Subtotal</span>
                        <span>{money(sideSubtotal)}</span>
                      </div>
                      {sideDiscount > 0 ? (
                        <div className="flex justify-between text-gold">
                          <span>Promo</span>
                          <span>−{money(sideDiscount)}</span>
                        </div>
                      ) : null}
                      <div className="flex justify-between font-semibold text-foreground">
                        <span>Total</span>
                        <span className="text-gold">{money(sideTotal)}</span>
                      </div>
                    </div>
                  ) : null}
                  <button type="button" className={cx(primaryButton, "w-full")} onClick={() => setCartOpen(true)} disabled={items.length === 0}>
                    {items.length === 0 ? "Cart is empty" : "Checkout in cart drawer"}
                  </button>
                </div>
              );
            })()}
            <Link href="/book" className={cx(ghostButton, "mt-3 w-full")}>
              Need a mix or clips? Book Me
            </Link>
          </aside>
        </div>
      </section>
      ) : null}

      {packs.length > 0 ? (
        <section id="packs" className="editorial-section mx-auto max-w-7xl scroll-mt-24 px-4 pt-0">
          <Reveal delayMs={50}>
            <div>
              <p className="micro-label">Downloads</p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
                Packs &amp; Kits
              </h2>
              <p className="mt-2 text-sm leading-6 text-[#94A3B8]">
                Published drum kits and sample packs from the Upload Center.
              </p>
            </div>
          </Reveal>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {packs.map((pack) => (
              <li
                key={pack.id}
                className="overflow-hidden rounded-2xl border border-white/12 bg-[#0f0f13]/88 backdrop-blur-xl"
              >
                <div className="aspect-square bg-black/40">
                  {pack.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={pack.coverUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center text-xs font-semibold tracking-wide text-muted uppercase">
                      Pack
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-white/10 px-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{pack.title}</p>
                    <p className="text-[11px] text-muted">Sample pack</p>
                  </div>
                  {pack.previewUrl ? (
                    <button
                      type="button"
                      className={cx(playButton, "h-8 w-8 shrink-0")}
                      aria-label={`Preview ${pack.title}`}
                      onClick={() =>
                        playTrack({
                          id: `pack-${pack.id}`,
                          title: pack.title,
                          style: "Pack",
                          genre: "Pack",
                          mood: "Sample",
                          bpm: 0,
                          key: "—",
                          tags: ["pack"],
                          audio: pack.previewUrl!,
                          gradient: "linear-gradient(145deg, #1a0a0c 0%, #881337 55%, #e11d48 140%)",
                          coverUrl: pack.coverUrl,
                          publishedAt: pack.createdAt.slice(0, 10),
                        })
                      }
                    >
                      ▶
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {photos.length > 0 ? (
        <section id="gallery" className="mx-auto max-w-7xl scroll-mt-20 px-4 pb-12">
          <h2 className="font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">Photo gallery</h2>
          <p className="mt-1 text-sm text-secondary">Published studio stills and cover art drops.</p>
          <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {photos.map((photo) => (
              <li key={photo.id} className="overflow-hidden rounded-2xl border border-white/12 bg-[#0f0f13]/88">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.imageUrl} alt={photo.title} className="aspect-square w-full object-cover" />
                <p className="truncate border-t border-white/10 px-3 py-2 text-xs font-semibold text-foreground">
                  {photo.title}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}


      {sectionVisible("faq") ? (
      <section className="border-t border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-10">
          <h2 className="font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">Questions</h2>
          <div className="mt-4 divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/12 bg-[#0f0f13]/88 backdrop-blur-xl">
            {faqs.map((item, index) => {
              const open = openFaq === index;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left transition hover:bg-white/[0.03]"
                    aria-expanded={open}
                    onClick={() => setOpenFaq(open ? null : index)}
                  >
                    <span className="text-sm font-semibold text-white">{item.q}</span>
                    <span
                      className={cx(
                        "grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[#C81D48]/40 text-sm font-bold text-[#C81D48] transition",
                        open && "bg-[#C81D48]/15 shadow-[0_0_16px_rgba(158,16,50,0.25)]",
                      )}
                      aria-hidden="true"
                    >
                      {open ? "−" : "+"}
                    </span>
                  </button>
                  <div className={cx("faq-panel", open && "is-open")}>
                    <div>
                      <p className="px-5 pb-5 text-sm leading-6 text-[#D1D5DB]">{item.a}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
      ) : null}
    </div>
  );
}

function CollectionPill({
  href,
  active,
  children,
}: {
  href: string;
  active?: boolean;
  children: string;
}) {
  return (
    <Link
      href={href}
      className={cx(
        "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition",
        active
          ? "border-[#C81D48]/50 bg-[#C81D48] text-white shadow-[0_0_16px_rgba(158,16,50,0.3)]"
          : "border-white/[0.1] bg-white/[0.04] text-[#CBD5E1] hover:border-[#C81D48]/35 hover:text-[#F8FAFC]",
      )}
    >
      {children}
    </Link>
  );
}

function PriceChip({ label, price }: { label: string; price: number }) {
  return (
    <span className="rounded-full border border-line bg-canvas px-3 py-1 text-secondary">
      {label} <span className="text-gold">{money(price)}</span>
    </span>
  );
}
