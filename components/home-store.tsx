"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BEATS, GENRES, LICENSES } from "@/lib/catalog";
import { BRAND_NAME, licenseById } from "@/lib/catalog";
import { PRODUCER_CREDIT } from "@/lib/brand";
import { formatPublishDate } from "@/lib/rights";
import { discountFromPromo } from "@/lib/promo";
import { cx, money } from "@/lib/format";
import type { Beat } from "@/lib/types";
import { CoverArt } from "@/components/cover-art";
import { PromoCodeField } from "@/components/promo-code-field";
import { useStudio } from "@/components/studio-provider";
import { ghostButton, playButton, primaryButton } from "@/components/ui";
import { fetchBeats } from "@/lib/supabase/studio";
import { createClientOrNull } from "@/utils/supabase/client";

const FAQS = [
  {
    q: "What license do I need?",
    a: `Basic Lease (MP3, $29.99) for smaller releases; Premium Lease (WAV + Stems, $99.99) when you need untagged WAV and stems; Exclusive Rights ($499.00) is an exclusive instrumental license (buyouts are not default). All tiers show advance, master points, publishing split, and required credit “${PRODUCER_CREDIT}”.`,
  },
  {
    q: "How do I receive my files?",
    a: "After checkout you get instant access in Your studio (/studio) under Library and Orders — re-download anytime from those tabs. This local build stubs Stripe/R2 checkout and keeps leases in-session; live orders also send download links to your email.",
  },
  {
    q: "Will these work in my DAW?",
    a: "Yes. Untagged 24-bit WAV leases and tracked-out stems import cleanly into Avid Pro Tools, FL Studio, Ableton Live, Logic Pro, Studio One, and Cubase. MP3 previews on the site are for auditioning and scratch tracks only — licensed deliveries are the WAV (and stems on Premium/Exclusive) you drop into your session.",
  },
  {
    q: "How long does mixing take?",
    a: "Stereo Mastering is 2 days (+$35 rush), Vocal Mix & Master is 4 days (+$50 rush), Full Stem Mix & Master is 7 days (+$75 rush), and Full Album Mix & Master is 21 days (+$350 rush). Upload stems on the booking form or share a Google Drive, Dropbox, or WeTransfer link.",
  },
  {
    q: "What is the refund policy?",
    a: "Beat leases are final once files are delivered. Corrupt or wrong-file replacements: email 10ktjaybooking@gmail.com within 24 hours. Full policy: /refund-policy. License scopes: /licensing.",
  },
  {
    q: "How much does Video Production & Clips cost?",
    a: "All video work is remote-only editing — no on-location music video shoots. Short-Form Clips are $10/clip, Buy 5 get 1 free ($50), or a 20-Clip Pack for $175. Visualizer / Lyric Video is $175. Video Editing & Color Grade (your footage) is $225. Book under Book Me → Video Production & Clips.",
  },
  {
    q: "What is the Full Album Mixing & Mastering rate?",
    a: "Full Album Mix & Master is $2,000, with rush options available. Bookings take a 50% deposit to lock work/dates, or you can pay in full up front. Balance is due before final unwatermarked delivery.",
  },
  {
    q: "How do the Package Deals / Bundles work?",
    a: "The Complete Remote Drop Bundle is $700 with a 7–14 day turnaround. It includes a beat lease, mix & master, remote edit/color grade of your footage, and short-form clips (rush options available). Multi-beat cart discounts also apply automatically when you buy multiple beats together.",
  },
  {
    q: "What are Editing Notes & Reference Links?",
    a: "Every video, clip, and bundle booking includes Editing Notes (same idea as Mixing Notes) plus an optional Reference Song / Video link so you can point to the exact sound and visual look you want.",
  },
  {
    q: "What are the revision, deposit, rights & consent rules?",
    a: "A 50% deposit locks work and dates; the balance is due before final unwatermarked delivery. Consolidated revision rounds apply (extra rounds billed separately). Raw footage and project files are not included by default. Clients must attest they own or have cleared rights to music, footage, logos, and likenesses — logged with attestation_hash and timestamp. Portfolio showcase consent is optional and toggleable.",
  },
  {
    q: "How do Reactions, Q&A, and Anonymous Stories work?",
    a: "All three live under the Reactions tab (/react) with an interactive dark map. Drop a reaction, ask a question, or share an anonymous story — the name field stays hidden by default for stories.",
  },
  {
    q: "How do accounts, memberships, and checkout work?",
    a: "Sign in with your email and password (or create an account). Insider and VIP memberships unlock perks. Checkout runs through Stripe once live keys are configured. Direct booking or collaboration questions go to 10ktjaybooking@gmail.com — admins can also reply from /admin via Resend.",
  },
];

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
  } = useStudio();
  const [genre, setGenre] = useState("All");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [catalog, setCatalog] = useState<Beat[]>(BEATS);
  const basic = LICENSES[0];
  const premium = LICENSES[1];
  const exclusive = LICENSES[2];

  useEffect(() => {
    const client = createClientOrNull();
    if (!client) return;
    let active = true;
    fetchBeats(client)
      .then((rows) => {
        if (active && rows.length) setCatalog(rows);
      })
      .catch(() => {
        /* keep local BEATS mock */
      });
    return () => {
      active = false;
    };
  }, []);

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
      <div className="border-b border-white/15 bg-[#0d0d11]/88 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 py-3">
          <CollectionPill href="/" active>
            Beats Catalog
          </CollectionPill>
          <CollectionPill href="/book">Book Me</CollectionPill>
        </div>
      </div>

      <section className="mx-auto max-w-7xl px-3 py-6 sm:px-4">
        <div className="glass-panel reveal-up grid overflow-hidden rounded-2xl lg:grid-cols-[1.15fr_0.85fr]">
          <div className="min-w-0 p-5 sm:p-8">
            <p className="text-xs font-semibold tracking-[0.22em] text-gold uppercase">Beat Catalog</p>
            <h1 className="mt-3 font-display text-[clamp(1.75rem,8vw,3.75rem)] leading-[0.95] font-bold tracking-tight break-words text-foreground sm:text-6xl">
              {BRAND_NAME}
            </h1>
            <p className="mt-4 text-sm font-semibold tracking-wide text-secondary uppercase">
              Untagged 24-bit WAVs · Instant Download · Stems · Pro Tools Ready
            </p>
            <p className="mt-4 max-w-xl text-sm leading-6 text-secondary">
              Shop leases the way a real beat store should feel — tight rows, clear licenses, and a cart that stays with
              you while the player keeps playing.
            </p>
            <a href="#catalog" className={cx(primaryButton, "mt-6")}>
              Shop the catalog
            </a>
          </div>
          <div className="relative min-h-[240px] border-t border-line bg-canvas p-6 lg:border-t-0 lg:border-l">
            <div className="relative mx-auto h-52 w-full max-w-sm">
              {featured.map((beat, index) => (
                <div
                  key={beat.id}
                  className="absolute overflow-hidden rounded-2xl border border-line shadow-lg"
                  style={{
                    width: 150,
                    height: 150,
                    left: 28 + index * 54,
                    top: 18 + index * 18,
                    transform: `rotate(${(index - 1) * 8}deg)`,
                    zIndex: index + 1,
                  }}
                >
                  <CoverArt title={beat.title} gradient={beat.gradient} className="h-full w-full" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="catalog" className="mx-auto max-w-7xl scroll-mt-20 px-4 pb-10">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-semibold text-foreground">Build your order</h2>
                <p className="mt-1 text-sm text-muted">Pick a lease tier, filter the rack, and add beats.</p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                <PriceChip label="Basic" price={basic.price} />
                <PriceChip label="Premium" price={premium.price} />
                <PriceChip label="Exclusive" price={exclusive.price} />
              </div>
            </div>

            <input
              value={catalogQuery}
              onChange={(event) => setCatalogQuery(event.target.value)}
              placeholder="Search titles, tags, moods, or keys"
              className="mb-3 h-11 w-full rounded-xl border border-line bg-canvas px-3 text-sm outline-none focus:border-gold"
            />

            <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
              {["All", ...GENRES].map((item) => (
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

            <ul className="space-y-3 md:hidden">
              {results.map((beat) => {
                const active = track?.id === beat.id;
                const inCart = items.some((item) => item.beatId === beat.id);
                const justAdded = lastAddedId === beat.id;
                return (
                  <li key={beat.id} className={cx("lift-card rounded-2xl border border-white/10 bg-white/[0.04] p-3 backdrop-blur-xl", active && "border-gold/50 shadow-[0_0_24px_rgba(225,29,72,0.2)]")}>
                    <div className="flex gap-3">
                      <CoverArt title={beat.title} gradient={beat.gradient} className="h-14 w-14 shrink-0 rounded-xl" />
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

            <div className="hidden overflow-x-auto rounded-2xl border border-line bg-panel md:block">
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
                            <CoverArt title={beat.title} gradient={beat.gradient} className="h-11 w-11 rounded-xl" />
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

          <aside className="h-fit min-w-0 rounded-2xl border border-line bg-panel p-4 lg:sticky lg:top-20">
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
                    <CoverArt key={beat.id} title={beat.title} gradient={beat.gradient} className="h-12 w-12 rounded-xl border border-line" />
                  ))}
                </div>
                <p className="text-sm text-muted">Your cart is empty. Use Add to cart on a beat row.</p>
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

      <section className="border-t border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-10">
          <h2 className="font-display text-2xl font-semibold text-foreground">Questions</h2>
          <div className="glass-panel mt-4 divide-y divide-white/10 overflow-hidden rounded-2xl">
            {FAQS.map((item, index) => {
              const open = openFaq === index;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left transition hover:bg-white/[0.03]"
                    aria-expanded={open}
                    onClick={() => setOpenFaq(open ? null : index)}
                  >
                    <span className="text-sm font-semibold text-foreground">{item.q}</span>
                    <span
                      className={cx(
                        "grid h-7 w-7 shrink-0 place-items-center rounded-full border border-gold/40 text-sm font-bold text-gold transition",
                        open && "bg-gold/15 shadow-[0_0_16px_rgba(225,29,72,0.25)]",
                      )}
                      aria-hidden="true"
                    >
                      {open ? "−" : "+"}
                    </span>
                  </button>
                  <div className={cx("faq-panel", open && "is-open")}>
                    <div>
                      <p className="px-4 pb-4 text-sm leading-6 text-secondary">{item.a}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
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
        "shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition",
        active
          ? "border-gold bg-gold text-white shadow-[0_0_20px_rgba(225,29,72,0.35)]"
          : "glass-soft text-secondary hover:-translate-y-0.5 hover:border-gold/40 hover:text-foreground",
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
