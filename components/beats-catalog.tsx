"use client";

import { LayoutGroup, motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LICENSES, licenseById } from "@/lib/catalog";
import { formatPublishDate } from "@/lib/rights";
import { resolveBeatTierPriceForBuyer } from "@/lib/custom-beat-prices";
import { discountFromPromo } from "@/lib/promo";
import { cx, money } from "@/lib/format";
import { formatTrackLabel } from "@/lib/track-label";
import type { Beat, LicenseId, PreviewMode } from "@/lib/types";
import { BeatCardScrubber } from "@/components/beat-card-scrubber";
import { BuySelectedBar } from "@/components/buy-selected-bar";
import { CoverArt } from "@/components/cover-art";
import { LicenseComparison } from "@/components/license-comparison";
import { PreviewModeToggle } from "@/components/preview-mode-toggle";
import { PromoCodeField } from "@/components/promo-code-field";
import { Reveal } from "@/components/reveal";
import { SalePrice } from "@/components/sale-price";
import { STUDIO_IMAGES, StudioPhotoBackdrop } from "@/components/studio-photo-backdrop";
import { useStudio } from "@/components/studio-provider";
import { TipJarButton } from "@/components/tip-jar";
import { ghostButton, playButton, primaryButton } from "@/components/ui";
import { DEFAULT_SITE_SETTINGS, type SiteSettings } from "@/lib/site-cms";
import { revealHidden, revealTransition, revealVisible } from "@/lib/motion";

/** Full Beats Catalog + lease comparison at /beats. */
export function BeatsCatalog() {
  const {
    track,
    playing,
    playTrack,
    openLicense,
    addToCart,
    items,
    removeFromCart,
    catalogQuery,
    setCatalogQuery,
    setCartOpen,
    lastAddedId,
    promo,
    setCatalogBeats,
    siteSettings,
    buyerCustomPrices,
  } = useStudio();
  const [genre, setGenre] = useState("All");
  const [catalog, setCatalog] = useState<Beat[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [settings, setSettings] = useState<SiteSettings>(siteSettings);
  const [previewModes, setPreviewModes] = useState<Record<string, PreviewMode>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkLicense, setBulkLicense] = useState<LicenseId>("basic");
  const liveSettings = { ...DEFAULT_SITE_SETTINGS, ...siteSettings, ...settings };
  const basic = { ...LICENSES[0], price: liveSettings.license_basic };
  const premium = { ...LICENSES[1], price: liveSettings.license_premium };
  const exclusive = { ...LICENSES[2], price: liveSettings.license_exclusive };

  useEffect(() => {
    let active = true;
    fetch("/api/catalog", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { ok?: boolean; beats?: Beat[] }) => {
        if (!active) return;
        const beats = data.beats ?? [];
        setCatalog(beats);
        setCatalogBeats(beats);
        setCatalogLoaded(true);
      })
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
    setSettings(siteSettings);
  }, [siteSettings]);

  useEffect(() => {
    let active = true;
    fetch("/api/site/content")
      .then((response) => response.json())
      .then((data: { ok?: boolean; settings?: SiteSettings }) => {
        if (!active || !data?.ok) return;
        if (data.settings) setSettings({ ...DEFAULT_SITE_SETTINGS, ...data.settings });
      })
      .catch(() => {
        /* keep defaults */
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

  function playBeat(beat: Beat) {
    const mode = previewModes[beat.id] ?? "full";
    const audio =
      mode === "layers" && beat.layersAudio ? beat.layersAudio : beat.audio;
    playTrack({ ...beat, audio });
  }

  function toggleSelected(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function buySelected() {
    const picked = catalog.filter((beat) => selectedIds.includes(beat.id));
    picked.forEach((beat, index) => {
      addToCart(beat, bulkLicense, { openCart: index === picked.length - 1 });
    });
    setSelectedIds([]);
  }

  return (
    <div>
      <div className="relative z-30 border-b border-white/[0.08] bg-[#070709]/45 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-3 py-2 md:px-4">
          <span className="shrink-0 rounded-full border border-[#C81D48]/50 bg-[#C81D48] px-3 py-1 text-xs font-medium text-white shadow-[0_0_16px_rgba(158,16,50,0.3)]">
            Beats Catalog
          </span>
          <Link
            href="/book"
            className="shrink-0 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1 text-xs font-medium text-[#CBD5E1] transition hover:border-[#C81D48]/35 hover:text-[#F8FAFC]"
          >
            Book Me
          </Link>
          <TipJarButton
            source="beats"
            className="shrink-0 rounded-full border border-[#E11D2E]/45 bg-[#E11D2E]/10 px-3 py-1 text-xs font-medium text-[#E11D2E] transition hover:bg-[#E11D2E]/20"
          />
        </div>
      </div>

      <div className="editorial-section ambient-red relative overflow-hidden">
        <StudioPhotoBackdrop src={STUDIO_IMAGES.beats} fadeOnScroll parallax />
        <Reveal delayMs={40} className="relative z-[1]">
          <LicenseComparison
            prices={{
              basic: basic.price,
              premium: premium.price,
              exclusive: exclusive.price,
            }}
          />
        </Reveal>
      </div>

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
                    Pick Basic, Premium, or Exclusive — then filter the rack, multi-select, and add beats.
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

            <LayoutGroup id="beats-genre-filters">
              <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
                {genres.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setGenre(item)}
                    className={cx(
                      "relative shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                      genre === item
                        ? "border-transparent text-white"
                        : "border-line bg-panel text-secondary hover:text-foreground",
                    )}
                  >
                    {genre === item ? (
                      <motion.span
                        layoutId="beats-genre-pill"
                        className="absolute inset-0 rounded-full bg-gold"
                        transition={{ type: "spring", stiffness: 420, damping: 36 }}
                      />
                    ) : null}
                    <span className="relative z-[1]">{item}</span>
                  </button>
                ))}
              </div>
            </LayoutGroup>

            {catalogLoaded && results.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/[0.08] bg-white/[0.03] px-4 py-10 text-center backdrop-blur-xl">
                <p className="font-display text-lg font-semibold text-foreground">No beats available right now</p>
                <p className="mx-auto mt-2 max-w-md text-sm text-secondary">
                  New drops are on the way. Check back soon or join the newsletter for early alerts.
                </p>
              </div>
            ) : null}

            <ul className="space-y-3 md:hidden">
              {results.map((beat, index) => {
                const active = track?.id === beat.id;
                const inCart = items.some((item) => item.beatId === beat.id);
                const justAdded = lastAddedId === beat.id;
                const selected = selectedIds.includes(beat.id);
                return (
                  <motion.li
                    key={beat.id}
                    initial={revealHidden}
                    whileInView={revealVisible}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={revealTransition(Math.min(index, 8) * 40)}
                    className={cx(
                      "editorial-card rounded-2xl border p-4",
                      selected ? "is-selected" : active ? "is-playing" : "border-white/[0.1]",
                    )}
                  >
                    <div className="flex gap-3">
                      <label className="mt-1 flex shrink-0 items-start">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-gold"
                          checked={selected}
                          onChange={() => toggleSelected(beat.id)}
                          aria-label={`Select ${beat.title}`}
                        />
                      </label>
                      <CoverArt
                        title={beat.title}
                        gradient={beat.gradient}
                        coverUrl={beat.coverUrl}
                        className="h-14 w-14 shrink-0 rounded-xl"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-foreground">
                          {formatTrackLabel(beat)}
                        </p>
                        <p className="mt-1 text-[11px] text-muted">
                          First published {formatPublishDate(beat.publishedAt)}
                        </p>
                        {beat.previewModeEnabled ? (
                          <div className="mt-2">
                            <PreviewModeToggle
                              mode={previewModes[beat.id] ?? "full"}
                              onChange={(mode) => {
                                setPreviewModes((map) => ({ ...map, [beat.id]: mode }));
                                if (active) {
                                  playTrack({
                                    ...beat,
                                    audio:
                                      mode === "layers" && beat.layersAudio
                                        ? beat.layersAudio
                                        : beat.audio,
                                  });
                                }
                              }}
                            />
                          </div>
                        ) : null}
                        {justAdded ? (
                          <p className="mt-1 text-[11px] font-semibold text-gold">Added to cart ✓</p>
                        ) : inCart ? (
                          <p className="mt-1 text-[11px] font-semibold text-gold">In cart</p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => playBeat(beat)}
                        aria-label={active && playing ? `Pause ${beat.title}` : `Play ${beat.title}`}
                        className={cx(playButton, "h-9 w-9 shrink-0")}
                      >
                        {active && playing ? "II" : "▶"}
                      </button>
                    </div>
                    {active && playing ? (
                      <div className="mt-3">
                        <BeatCardScrubber
                          trackId={beat.id}
                          src={
                            (previewModes[beat.id] ?? "full") === "layers" && beat.layersAudio
                              ? beat.layersAudio
                              : beat.audio
                          }
                        />
                      </div>
                    ) : null}
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <SalePrice
                        priced={resolveBeatTierPriceForBuyer(
                          {
                            id: beat.id,
                            priceBasic: beat.priceBasic,
                            pricePremium: beat.pricePremium,
                            priceExclusive: beat.priceExclusive,
                            salePrice: beat.salePrice,
                          },
                          "basic",
                          liveSettings,
                          buyerCustomPrices,
                        )}
                        amountClassName="text-sm font-semibold text-gold"
                      />
                      <button
                        type="button"
                        className={cx(primaryButton, "cta-sheen h-9 px-3")}
                        onClick={() => openLicense(beat)}
                      >
                        <span className="cta-sheen-label">{inCart ? "Update cart" : "Add to cart"}</span>
                      </button>
                    </div>
                  </motion.li>
                );
              })}
            </ul>

            <div
              className={cx(
                "hidden overflow-x-auto rounded-2xl border border-white/[0.08] bg-white/[0.03] backdrop-blur-xl md:block",
                results.length === 0 && "md:hidden",
              )}
            >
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
                    const selected = selectedIds.includes(beat.id);
                    return (
                      <tr
                        key={beat.id}
                        className={cx(
                          "border-b border-line-soft last:border-b-0 hover:bg-row-hover",
                          active && "bg-row-hover",
                          selected && "bg-[#E11D2E]/8 shadow-[inset_0_0_0_1px_rgba(225,29,46,0.45)]",
                        )}
                      >
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              className="h-4 w-4 accent-gold"
                              checked={selected}
                              onChange={() => toggleSelected(beat.id)}
                              aria-label={`Select ${beat.title}`}
                            />
                            <CoverArt
                              title={beat.title}
                              gradient={beat.gradient}
                              coverUrl={beat.coverUrl}
                              className="h-11 w-11 rounded-xl"
                            />
                            <button
                              type="button"
                              onClick={() => playBeat(beat)}
                              aria-label={active && playing ? `Pause ${beat.title}` : `Play ${beat.title}`}
                              className={cx(playButton, "h-8 w-8")}
                            >
                              {active && playing ? "II" : "▶"}
                            </button>
                          </div>
                        </td>
                        <td className="min-w-0 px-3 py-2">
                          <p className="font-semibold text-foreground">{formatTrackLabel(beat)}</p>
                          <p className="text-xs text-muted">
                            {beat.genre} · {beat.tags.slice(0, 2).join(" · ")}
                          </p>
                          {beat.previewModeEnabled ? (
                            <div className="mt-2">
                              <PreviewModeToggle
                                mode={previewModes[beat.id] ?? "full"}
                                onChange={(mode) => {
                                  setPreviewModes((map) => ({ ...map, [beat.id]: mode }));
                                  if (active) {
                                    playTrack({
                                      ...beat,
                                      audio:
                                        mode === "layers" && beat.layersAudio
                                          ? beat.layersAudio
                                          : beat.audio,
                                    });
                                  }
                                }}
                              />
                            </div>
                          ) : null}
                          {justAdded ? (
                            <p className="mt-1 text-[11px] font-semibold text-gold">Added to cart ✓</p>
                          ) : inCart ? (
                            <p className="mt-1 text-[11px] font-semibold text-gold">In cart</p>
                          ) : null}
                          {active && playing ? (
                            <div className="mt-2 max-w-xs">
                              <BeatCardScrubber
                                trackId={beat.id}
                                src={
                                  (previewModes[beat.id] ?? "full") === "layers" && beat.layersAudio
                                    ? beat.layersAudio
                                    : beat.audio
                                }
                              />
                            </div>
                          ) : null}
                        </td>
                        <td className="hidden px-3 py-2 text-xs text-secondary lg:table-cell">
                          {formatPublishDate(beat.publishedAt)}
                        </td>
                        <td className="px-3 py-2 text-secondary">{beat.bpm}</td>
                        <td className="px-3 py-2 text-secondary">{beat.key}</td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <SalePrice
                              priced={resolveBeatTierPriceForBuyer(
                                {
                                  id: beat.id,
                                  priceBasic: beat.priceBasic,
                                  pricePremium: beat.pricePremium,
                                  priceExclusive: beat.priceExclusive,
                                  salePrice: beat.salePrice,
                                },
                                "basic",
                                liveSettings,
                                buyerCustomPrices,
                              )}
                              amountClassName="text-sm font-semibold text-gold"
                            />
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

          <aside className="h-fit min-w-0 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5 backdrop-blur-xl lg:sticky lg:top-20">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-xl font-semibold text-foreground">Your cart</h3>
              <button
                type="button"
                className="text-xs font-semibold text-gold hover:underline"
                onClick={() => setCartOpen(true)}
              >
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
                    ? "Your cart is empty."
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
                      <button
                        type="button"
                        className="text-xs text-muted hover:text-studio"
                        onClick={() => removeFromCart(item.beatId)}
                      >
                        Remove
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {(() => {
              const sideSubtotal = items.reduce((sum, item) => sum + item.price, 0);
              const sideDiscount = discountFromPromo(sideSubtotal, promo, {
                itemCount: Math.max(1, items.length),
              });
              const sideTotal = Math.max(0, sideSubtotal - sideDiscount);
              return (
                <div className="mt-4 space-y-3">
                  <PromoCodeField
                    subtotal={sideSubtotal}
                    itemCount={Math.max(1, items.length)}
                    categories={["beats"]}
                  />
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
                  <button
                    type="button"
                    className={cx(primaryButton, "w-full")}
                    onClick={() => setCartOpen(true)}
                    disabled={items.length === 0}
                  >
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
      <BuySelectedBar
        count={selectedIds.length}
        license={bulkLicense}
        onLicense={setBulkLicense}
        onBuy={buySelected}
      />
    </div>
  );
}

function PriceChip({ label, price }: { label: string; price: number }) {
  return (
    <span className="rounded-full border border-line bg-canvas px-3 py-1 text-secondary">
      {label} <span className="tabular-nums text-gold">{money(price)}</span>
    </span>
  );
}
