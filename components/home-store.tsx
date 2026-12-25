"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BRAND_NAME, CLIP_PACKAGES, LICENSES, PACKAGES, VIDEO_PACKAGES } from "@/lib/catalog";
import { cx, money } from "@/lib/format";
import { resolveCatalogItemPrice } from "@/lib/pricing";
import { formatTrackLabel } from "@/lib/track-label";
import type { Beat, PreviewMode, StorefrontPack } from "@/lib/types";
import { BuySelectedBar } from "@/components/buy-selected-bar";
import { FreebieModal } from "@/components/freebie-modal";
import { HeroScroll } from "@/components/hero-scroll";
import {
  HomeCarousel,
  HomeCommunity,
  HomeCta,
  HomeFeatureGrid,
  HomePricing,
  HomeStatsAndQuotes,
} from "@/components/home-sections";
import type { HomeHighlights } from "@/lib/home-highlights";
import { PackageComparison } from "@/components/package-comparison";
import { PreviewModeToggle } from "@/components/preview-mode-toggle";
import { Reveal } from "@/components/reveal";
import { SalePrice } from "@/components/sale-price";
import { useStudio } from "@/components/studio-provider";
import { TipJarButton } from "@/components/tip-jar";
import { playButton, primaryButton } from "@/components/ui";
import { EASE_OUT } from "@/lib/motion";
import {
  DEFAULT_FAQS,
  DEFAULT_SITE_SECTIONS,
  DEFAULT_SITE_SETTINGS,
  FAQ_CATEGORIES,
  faqCategoryLabel,
  normalizeFaqCategory,
  type FaqCategoryId,
  type SiteSection,
  type SiteSettings,
} from "@/lib/site-cms";

type FaqItem = { id: string; q: string; a: string; category: FaqCategoryId };

const FALLBACK_FAQS: FaqItem[] = DEFAULT_FAQS.map((faq, index) => ({
  id: `fallback-${index}`,
  q: faq.question,
  a: faq.answer,
  category: faq.category,
}));

/** Full homepage: hero, services overview, packs/gallery, FAQ — catalog lives at /beats. */
export function HomeStore() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const { playTrack, setCatalogBeats, promo } = useStudio();
  const [openFaq, setOpenFaq] = useState<string | null>(FALLBACK_FAQS[0]?.id ?? null);
  const [packs, setPacks] = useState<StorefrontPack[]>([]);
  const [selectedPackIds, setSelectedPackIds] = useState<string[]>([]);
  const [packCheckoutPending, setPackCheckoutPending] = useState(false);
  const [faqs, setFaqs] = useState<FaqItem[]>(FALLBACK_FAQS);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [sections, setSections] = useState<SiteSection[]>(DEFAULT_SITE_SECTIONS);
  const [previewModes, setPreviewModes] = useState<Record<string, PreviewMode>>({});
  const [freebie, setFreebie] = useState<StorefrontPack | null>(null);
  const [highlights, setHighlights] = useState<HomeHighlights>({
    stats: { beats: 0, packs: 0, previews: 0, publicReactions: 0, faqs: 0, packages: 0 },
    carousel: [],
    testimonials: [],
  });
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
        }) => {
          if (!active) return;
          setCatalogBeats(data.beats ?? []);
          setPacks(data.packs ?? []);
          // Photos stay Contact-only (owner portrait) — no homepage gallery.
        },
      )
      .catch(() => {
        if (!active) return;
        setCatalogBeats([]);
      });
    return () => {
      active = false;
    };
  }, [setCatalogBeats]);

  useEffect(() => {
    let active = true;
    fetch("/api/home/highlights", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: HomeHighlights & { ok?: boolean }) => {
        if (!active || !data?.ok) return;
        setHighlights({
          stats: data.stats ?? { beats: 0, packs: 0, previews: 0, publicReactions: 0, faqs: 0, packages: 0 },
          carousel: Array.isArray(data.carousel) ? data.carousel : [],
          testimonials: Array.isArray(data.testimonials) ? data.testimonials : [],
        });
      })
      .catch(() => {
        /* keep empty live counts */
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/site/content", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: {
        ok?: boolean;
        faqs?: Array<{ id: string; question: string; answer: string; category?: string }>;
        settings?: SiteSettings;
        sections?: SiteSection[];
      }) => {
        if (!active || !data?.ok) return;
        if (data.settings) setSettings(data.settings);
        if (data.sections?.length) setSections(data.sections);
        if (data.faqs?.length) {
          const next = data.faqs.map((faq) => ({
            id: faq.id,
            q: faq.question,
            a: faq.answer,
            category: normalizeFaqCategory(faq.category),
          }));
          setFaqs(next);
          setOpenFaq((current) => {
            if (current && next.some((faq) => faq.id === current)) return current;
            return next[0]?.id ?? null;
          });
        }
      })
      .catch(() => {
        /* keep static fallbacks */
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      <div className="home-continuum">
        <div className="home-continuum-glow" aria-hidden="true" />
        {sectionVisible("hero") ? (
          <HeroScroll className="relative z-[1]">
            <div className="hero-copy relative mx-auto flex max-w-7xl flex-col justify-end px-4 py-8 sm:px-6 sm:py-14 lg:min-h-[inherit] lg:py-16">
              <Reveal delayMs={0}>
                <p className="micro-label">Video Editing · Mix &amp; Master · Beat leases</p>
              </Reveal>
              <Reveal delayMs={50}>
                <h1 className="mt-2.5 max-w-4xl font-display text-[clamp(2rem,7vw,4.5rem)] leading-[0.92] font-bold tracking-[-0.04em] break-words text-white sm:mt-3">
                  Video Editing {money(VIDEO_PACKAGES.find((item) => item.id === "edit-grade")?.price ?? 225)}
                </h1>
              </Reveal>
              <Reveal delayMs={70}>
                <p className="mt-2 font-display text-lg font-semibold text-white/90 sm:text-xl">
                  {settings.hero_headline || BRAND_NAME}
                </p>
              </Reveal>
              <Reveal delayMs={90}>
                <p className="mt-3 max-w-md text-sm leading-6 text-[#CBD5E1] sm:mt-4 sm:max-w-lg sm:text-base sm:leading-7">
                  Full assembly edit from your footage, synced to your mix.{" "}
                  {settings.hero_subheadline ===
                  "Lease beats with clear tiers, or book mix/master and video clips — pricing up front, stems when you need them."
                    ? DEFAULT_SITE_SETTINGS.hero_subheadline
                    : settings.hero_subheadline}
                </p>
              </Reveal>
              <Reveal delayMs={130}>
                <div className="mt-5 flex flex-wrap items-center gap-2.5 sm:mt-7 sm:gap-3">
                  <Link
                    href="/book"
                    className="cta-sheen inline-flex min-h-11 items-center justify-center rounded-full bg-gradient-to-r from-[#9E1032] to-[#E11D2E] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(225,29,46,0.4)] transition hover:brightness-110 active:scale-[0.98] sm:px-6"
                  >
                    <span className="cta-sheen-label">Book Me</span>
                  </Link>
                  <Link
                    href="/beats"
                    className="glass-soft inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2.5 text-sm font-semibold text-[#F8FAFC] transition hover:text-white active:scale-[0.98] sm:px-5"
                  >
                    {settings.hero_cta || "Shop beats"}
                  </Link>
                </div>
              </Reveal>
              <Reveal delayMs={170}>
                <p className="mt-4 max-w-2xl text-[11px] leading-5 text-[#94A3B8] tabular-nums sm:mt-5 sm:text-xs sm:leading-6">
                  <span className="font-semibold text-[#E5E7EB]">Leases</span> Basic {money(basic.price)} · Premium{" "}
                  {money(premium.price)} · Exclusive {money(exclusive.price)}
                  <span className="mx-2 text-white/20" aria-hidden="true">
                    |
                  </span>
                  <span className="font-semibold text-[#E5E7EB]">Book Me</span> Mix from{" "}
                  {money(PACKAGES[0]?.price ?? 65)} · Clips from {money(CLIP_PACKAGES[0]?.price ?? 14)}
                </p>
              </Reveal>
            </div>
          </HeroScroll>
        ) : null}

        <HomeFeatureGrid settings={settings} />
        <HomeCarousel items={highlights.carousel} />

        <section className="editorial-section relative z-[1] mx-auto max-w-7xl px-4 pt-0">
          <Reveal delayMs={40}>
            <div className="mb-8 max-w-2xl">
              <p className="micro-label">Studio services</p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
                Mix, master, and video editing — flat rates
              </h2>
              <p className="mt-2 text-sm leading-6 text-[#94A3B8]">
                Clear turnarounds on mix, master, and video editing. Book a package, or jump to the beat rack for leases.
              </p>
            </div>
            <PackageComparison
              variant="home"
              onSelect={(id) => {
                const isVideo =
                  id.startsWith("clip-") ||
                  id === "edit-grade" ||
                  id.includes("visualizer") ||
                  id.includes("video");
                router.push(isVideo ? "/book?tab=video" : "/book");
              }}
            />
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/book"
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-gradient-to-r from-[#9E1032] to-[#E11D2E] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_20px_rgba(225,29,46,0.3)] transition hover:brightness-110"
              >
                Open Book Me
              </Link>
              <Link
                href="/beats"
                className="glass-soft inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold text-[#F8FAFC] transition hover:text-white"
              >
                Browse Beats Catalog →
              </Link>
            </div>
          </Reveal>
        </section>
      </div>

      <HomePricing settings={settings} />

      {sectionVisible("catalog") ? (
        <section id="leases" className="editorial-section mx-auto max-w-7xl scroll-mt-24 px-4 pt-0">
          <Reveal delayMs={60}>
            <div className="glass-hairline rounded-2xl p-6 sm:p-8">
              <p className="micro-label">Beat leases</p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
                Shop the catalog
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-[#94A3B8]">
                Basic {money(basic.price)} · Premium {money(premium.price)} · Exclusive {money(exclusive.price)}. Compare
                tiers, filter the rack, and check out on the Beats page.
              </p>
              <Link
                href="/beats"
                className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full bg-gradient-to-r from-[#9E1032] to-[#E11D2E] px-6 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(225,29,46,0.35)] transition hover:brightness-110"
              >
                Go to Beats Catalog
              </Link>
            </div>
          </Reveal>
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
            {packs.map((pack) => {
              const mode = previewModes[pack.id] ?? "full";
              const previewAudio =
                mode === "layers" && pack.layersPreviewUrl
                  ? pack.layersPreviewUrl
                  : pack.previewUrl;
              const label = formatTrackLabel({
                title: pack.title,
                bpm: pack.bpm,
                key: pack.key,
                genre: pack.genre || (pack.kind === "vault" ? "Vault" : "Pack"),
              });
              const selected = selectedPackIds.includes(pack.id);
              return (
                <li
                  key={pack.id}
                  className={cx(
                    "overflow-hidden rounded-2xl border bg-white/[0.03] backdrop-blur-xl",
                    selected ? "border-[#E11D2E]/70 shadow-[0_0_18px_rgba(225,29,46,0.18)]" : "border-white/[0.08]",
                  )}
                >
                  <div className="aspect-square bg-black/40">
                    {pack.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={pack.coverUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="grid h-full place-items-center text-xs font-semibold tracking-wide text-muted uppercase">
                        {pack.kind === "vault" ? "Vault" : "Pack"}
                      </div>
                    )}
                  </div>
                  <div className="space-y-2 border-t border-white/10 px-3 py-3">
                    <label className="flex items-center gap-2 text-xs text-secondary">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-gold"
                        checked={selected}
                        onChange={() =>
                          setSelectedPackIds((prev) =>
                            prev.includes(pack.id) ? prev.filter((id) => id !== pack.id) : [...prev, pack.id],
                          )
                        }
                      />
                      Select pack
                    </label>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{label}</p>
                        <p className="text-[11px] text-muted">
                          {pack.kind === "vault" ? "Vault drop" : "Sample pack"}
                          {pack.isFreebie ? " · Freebie" : ""}
                        </p>
                        {pack.price != null && Number(pack.price) > 0 ? (
                          <p className="mt-1 text-xs">
                            <SalePrice
                              priced={resolveCatalogItemPrice(pack, pack.kind === "vault" ? "vault" : "packs", settings)}
                              amountClassName="text-xs font-semibold text-gold"
                            />
                          </p>
                        ) : pack.isFreebie ? (
                          <p className="mt-1 text-xs font-semibold text-gold">Free with email</p>
                        ) : null}
                      </div>
                      {previewAudio ? (
                        <button
                          type="button"
                          className={cx(playButton, "h-8 w-8 shrink-0")}
                          aria-label={`Preview ${pack.title}`}
                          onClick={() =>
                            playTrack({
                              id: `pack-${pack.id}`,
                              title: pack.title,
                              style: pack.genre || "Pack",
                              genre: pack.genre || "Pack",
                              mood: "Sample",
                              bpm: pack.bpm || 0,
                              key: pack.key || "—",
                              tags: [pack.kind === "vault" ? "vault" : "pack"],
                              audio: previewAudio,
                              layersAudio: pack.layersPreviewUrl,
                              previewModeEnabled: pack.previewModeEnabled,
                              previewStartSec: pack.previewStartSec,
                              previewWindowMode: pack.previewWindowMode,
                              durationSec: pack.durationSec,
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
                    {pack.previewModeEnabled ? (
                      <PreviewModeToggle
                        mode={mode}
                        onChange={(next) => setPreviewModes((map) => ({ ...map, [pack.id]: next }))}
                      />
                    ) : null}
                    {pack.isFreebie ? (
                      <button
                        type="button"
                        className={cx(primaryButton, "h-8 w-full px-3 text-xs")}
                        onClick={() => setFreebie(pack)}
                      >
                        Get free download
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-4">
            <TipJarButton
              source="book"
              className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#E11D2E]/45 bg-[#E11D2E]/10 px-4 text-sm font-semibold text-[#E11D2E] transition hover:bg-[#E11D2E]/20"
            />
          </div>
        </section>
      ) : null}

      {freebie ? (
        <FreebieModal
          uploadId={freebie.id}
          title={freebie.title}
          onClose={() => setFreebie(null)}
        />
      ) : null}

      <BuySelectedBar
        count={selectedPackIds.length}
        license="basic"
        onLicense={() => undefined}
        hideLicense
        disabled={packCheckoutPending}
        onBuy={() => {
          const paid = packs.filter(
            (pack) => selectedPackIds.includes(pack.id) && !pack.isFreebie && Number(pack.price) > 0,
          );
          if (paid.length === 0) {
            const free = packs.find((pack) => selectedPackIds.includes(pack.id) && pack.isFreebie);
            if (free) setFreebie(free);
            return;
          }
          setPackCheckoutPending(true);
          fetch("/api/checkout/packs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              packIds: paid.map((pack) => pack.id),
              promoCode: promo?.code ?? "",
            }),
          })
            .then((response) => response.json())
            .then((data: { ok?: boolean; url?: string; error?: string }) => {
              if (data?.ok && data.url) window.location.href = data.url;
            })
            .finally(() => setPackCheckoutPending(false));
        }}
      />

      <HomeStatsAndQuotes highlights={highlights} />

      {sectionVisible("faq") ? (
        <section className="editorial-section relative" aria-labelledby="home-faq-heading">
          <div className="mx-auto max-w-7xl px-4">
            <Reveal delayMs={40}>
              <h2
                id="home-faq-heading"
                className="font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl"
              >
                FAQ
              </h2>
            </Reveal>
            <div className="mt-6 space-y-6">
              {FAQ_CATEGORIES.map((cat, catIndex) => {
                const items = faqs.filter((faq) => faq.category === cat.id);
                if (!items.length) return null;
                return (
                  <Reveal key={cat.id} delayMs={60 + catIndex * 40}>
                    <div>
                      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9CA3AF]">
                        {faqCategoryLabel(cat.id)}
                      </h3>
                      <div
                        className="divide-y divide-white/[0.08] overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03] backdrop-blur-xl"
                        role="list"
                      >
                        {items.map((item) => {
                          const open = openFaq === item.id;
                          const panelId = `faq-panel-${item.id}`;
                          const buttonId = `faq-button-${item.id}`;
                          return (
                            <div key={item.id} role="listitem">
                              <h4 className="m-0">
                                <button
                                  id={buttonId}
                                  type="button"
                                  className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left transition hover:bg-white/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#C81D48]"
                                  aria-expanded={open}
                                  aria-controls={panelId}
                                  onClick={() => setOpenFaq(open ? null : item.id)}
                                  onKeyDown={(event) => {
                                    if (event.key === "Escape" && open) {
                                      event.preventDefault();
                                      setOpenFaq(null);
                                    }
                                  }}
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
                              </h4>
                              <AnimatePresence initial={false}>
                                {open ? (
                                  <motion.div
                                    id={panelId}
                                    key={panelId}
                                    role="region"
                                    aria-labelledby={buttonId}
                                    initial={reduce ? false : { height: 0, opacity: 0 }}
                                    animate={{ height: "auto", opacity: 1 }}
                                    exit={reduce ? undefined : { height: 0, opacity: 0 }}
                                    transition={{ duration: reduce ? 0 : 0.28, ease: EASE_OUT }}
                                    className="overflow-hidden"
                                  >
                                    {/* Plain text only — never inject HTML from CMS */}
                                    <p className="px-5 pb-5 text-sm leading-6 text-[#D1D5DB]">{item.a}</p>
                                  </motion.div>
                                ) : null}
                              </AnimatePresence>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      <HomeCommunity />

      <HomeCta />
    </div>
  );
}
