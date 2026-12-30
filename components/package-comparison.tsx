"use client";

import { LayoutGroup, motion } from "framer-motion";
import { useId, useState, type ReactNode } from "react";
import { GlassGlint } from "@/components/glass-glint";
import { CLIP_PACKAGES, MIX_MASTER_CARD_IDS, PACKAGES, VIDEO_PACKAGES, clipPackSaveVsSingles } from "@/lib/catalog";
import { cx, money } from "@/lib/format";
import type { HomePodcastGroup } from "@/lib/home-podcast";
import { HOME_VIDEO_EDITING_SUMMARY } from "@/lib/newsletter-lock";
import type { MixPackage } from "@/lib/types";
import { STUDIO_IMAGES, StudioPhotoBackdrop } from "@/components/studio-photo-backdrop";
import { SavingsBadge } from "@/components/ui";

type Props = {
  mixItems?: MixPackage[];
  clipItems?: MixPackage[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  /** Homepage reframes the right column around video editing without changing /book. */
  variant?: "book" | "home";
  /** Adds a third Podcast Editing column on the homepage. */
  podcastItems?: HomePodcastGroup[];
  podcastNote?: string;
};

type CompareItem = Pick<MixPackage, "id" | "name" | "price" | "summary"> & { from?: boolean };

/** Homepage mix compare uses the Book Me five-tier ladder. */
const HOME_MIX_COMPARE: MixPackage[] = MIX_MASTER_CARD_IDS.map((id) => PACKAGES.find((pkg) => pkg.id === id)).filter(
  (pkg): pkg is MixPackage => Boolean(pkg),
);

const HOME_VIDEO_EDITING: MixPackage = {
  ...(VIDEO_PACKAGES.find((item) => item.id === "edit-grade") ?? {
    id: "edit-grade",
    category: "video",
    name: "Video Editing",
    price: 225,
    days: 7,
    rush: 60,
    summary: HOME_VIDEO_EDITING_SUMMARY,
    includes: ["Assembly edit from your footage", "Audio sync to your mix", "Two revisions"],
  }),
  summary: HOME_VIDEO_EDITING_SUMMARY,
};

/** Side-by-side mix vs clip package hierarchy above the booking form. */
export function PackageComparison({
  mixItems,
  clipItems,
  selectedId,
  onSelect,
  variant = "book",
  podcastItems,
  podcastNote,
}: Props) {
  const home = variant === "home";
  const [openColumn, setOpenColumn] = useState<string | null>(null);
  const collapse = (id: string) =>
    home
      ? { open: openColumn === id, onToggle: () => setOpenColumn((current) => (current === id ? null : id)) }
      : undefined;
  const bookMix = MIX_MASTER_CARD_IDS.map((id) => PACKAGES.find((pkg) => pkg.id === id)).filter(
    (pkg): pkg is MixPackage => Boolean(pkg),
  );
  const leftItems = mixItems ?? (home ? HOME_MIX_COMPARE : bookMix);
  const rightItems = clipItems ?? (home ? [HOME_VIDEO_EDITING, ...CLIP_PACKAGES] : VIDEO_PACKAGES);
  const podcast = home && podcastItems?.length ? podcastItems : null;

  return (
    <section id="compare-packages" className="scroll-mt-24" aria-labelledby="package-compare-heading">
      <div className="mb-5">
        <p className="micro-label">Compare</p>
        <h2
          id="package-compare-heading"
          className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl"
        >
          {podcast ? "Mix & master, video, and podcast editing" : home ? "Mix & master vs video editing" : "Mix & master vs video"}
        </h2>
        <p className={cx("mt-2 hidden max-w-xl text-sm leading-6 text-[#94A3B8]", home ? "lg:block" : "md:block")}>
          Flat rates before you book — pick a column, then continue to the form.
        </p>
        <p className={cx("mt-2 text-sm leading-6 text-[#94A3B8]", home ? "lg:hidden" : "md:hidden")}>
          {home ? "Tap a service to see packages." : "Pick a package, then book."}
        </p>
      </div>

      <div className={cx("grid", home ? "gap-2.5 lg:gap-4" : "gap-4", podcast ? "lg:grid-cols-3" : "lg:grid-cols-2")}>
        <CompareColumn
          eyebrow="Mixing & Mastering"
          collapse={collapse("mix")}
          items={leftItems}
          selectedId={selectedId}
          onSelect={onSelect}
          footer={
            home ? (
              <p className="mt-3 text-xs leading-5 text-[#F8FAFC]">
                3-Track Packs &amp; 5-Track EPs available · +$200/additional album track
              </p>
            ) : null
          }
        />
        <CompareColumn
          eyebrow={home ? "Video Editing" : "Video"}
          collapse={collapse("video")}
          items={rightItems}
          selectedId={selectedId}
          onSelect={onSelect}
          accent
          featuredId={home ? "edit-grade" : undefined}
        />
        {podcast ? (
          <CompareColumn
            eyebrow="Podcast Editing"
            image={STUDIO_IMAGES.podcast}
            items={podcast}
            selectedId={selectedId}
            onSelect={onSelect}
            collapse={collapse("podcast")}
            footer={podcastNote ? <p className="mt-3 text-xs leading-5 text-[#F8FAFC]">{podcastNote}</p> : null}
          />
        ) : null}
      </div>
    </section>
  );
}

function CompareColumn({
  eyebrow,
  items,
  selectedId,
  onSelect,
  accent,
  featuredId,
  footer,
  image,
  collapse,
}: {
  eyebrow: string;
  items: CompareItem[];
  image?: string;
  /** Below lg the column folds into a single row with its starting price. */
  collapse?: { open: boolean; onToggle: () => void };
  selectedId?: string;
  onSelect?: (id: string) => void;
  accent?: boolean;
  featuredId?: string;
  footer?: ReactNode;
}) {
  const bodyId = useId();
  const from = items.length ? Math.min(...items.map((item) => item.price)) : null;
  return (
    <GlassGlint
      className={cx(
        "studio-offer-card editorial-card rounded-2xl",
        collapse ? "px-4 py-3 lg:p-5" : "p-4 sm:p-5",
        accent && "shadow-[0_0_32px_rgba(225,29,46,0.12)]",
      )}
    >
      <StudioPhotoBackdrop
        src={image ?? (eyebrow.toLowerCase().includes("mix") ? STUDIO_IMAGES.mixMaster : STUDIO_IMAGES.videoEditing)}
        hoverZoom
      />
      {collapse ? (
        <button
          type="button"
          aria-expanded={collapse.open}
          aria-controls={bodyId}
          onClick={collapse.onToggle}
          className="flex min-h-11 w-full items-center justify-between gap-3 text-left lg:hidden"
        >
          <span className="min-w-0">
            <span className="micro-label block">{eyebrow}</span>
            {from != null ? (
              <span className="mt-1 block font-display text-base font-bold tracking-tight text-white tabular-nums">
                From {money(from)}
              </span>
            ) : null}
          </span>
          <span
            className={cx(
              "grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[#C81D48]/40 text-sm font-bold text-[#C81D48] transition",
              collapse.open && "bg-[#C81D48]/15 shadow-[0_0_16px_rgba(158,16,50,0.25)]",
            )}
            aria-hidden="true"
          >
            {collapse.open ? "−" : "+"}
          </span>
        </button>
      ) : null}
      <p className={cx("micro-label", collapse && "hidden lg:block")}>{eyebrow}</p>
      <div id={bodyId} className={cx(collapse && !collapse.open && "hidden lg:block")}>
        <LayoutGroup id={`package-tier-${eyebrow}`}>
          <ul className={cx(collapse ? "mt-3 space-y-1.5 lg:mt-4 lg:space-y-2" : "mt-4 space-y-2")}>
            {items.map((item) => {
              const active = item.id === selectedId;
              const featured = item.id === featuredId;
              return (
                <li key={item.id} className="relative">
                  <button
                    type="button"
                    onClick={() => onSelect?.(item.id)}
                    className={cx(
                      "relative z-[1] flex w-full items-start justify-between gap-3 rounded-xl border text-left transition",
                      collapse
                        ? cx("px-3 py-2.5", featured ? "lg:px-3.5 lg:py-4" : "lg:py-3")
                        : featured
                          ? "px-3.5 py-4"
                          : "px-3 py-3",
                      !featured && featuredId ? "opacity-95" : null,
                      active
                        ? "border-transparent text-white"
                        : "border-white/[0.08] bg-black/20 hover:border-[#E11D2E]/40",
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId={`package-tier-active-${eyebrow}`}
                        className="absolute inset-0 rounded-xl border border-[#E11D2E] bg-[#E11D2E]/10"
                        transition={{ type: "spring", stiffness: 420, damping: 36 }}
                      />
                    ) : null}
                    <span className="relative z-[1] min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span
                          className={cx(
                            "block font-semibold text-white",
                            featured ? "text-base" : featuredId ? "text-xs" : "text-sm",
                          )}
                        >
                          {item.name}
                        </span>
                        {(() => {
                          const save = clipPackSaveVsSingles(item);
                          return save != null ? <SavingsBadge amount={save} /> : null;
                        })()}
                      </span>
                      <span
                        className={cx(
                          "mt-0.5 hidden leading-5 text-[#94A3B8]",
                          collapse ? "lg:block" : "md:block",
                          featured ? "text-sm" : "text-xs",
                        )}
                      >
                        {item.summary}
                      </span>
                    </span>
                    <span
                      className={cx(
                        "relative z-[1] shrink-0 font-display font-bold tracking-tight text-[#E11D2E] tabular-nums",
                        featured ? "text-lg" : featuredId ? "text-sm" : "text-base",
                      )}
                    >
                      {item.from ? <span className="mr-1 font-sans text-xs font-medium text-[#94A3B8]">From</span> : null}
                      {money(item.price)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </LayoutGroup>
        {footer}
      </div>
    </GlassGlint>
  );
}
