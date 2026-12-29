"use client";

import { LayoutGroup, motion } from "framer-motion";
import { GlassGlint } from "@/components/glass-glint";
import { CLIP_PACKAGES, MIX_MASTER_CARD_IDS, PACKAGES, VIDEO_PACKAGES, clipPackSaveVsSingles } from "@/lib/catalog";
import { cx, money } from "@/lib/format";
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
};

/** Homepage compare stays on the previous three mix rows so Book Me card copy can change independently. */
const HOME_MIX_COMPARE: MixPackage[] = [
  {
    id: "stereo",
    category: "mix",
    name: "Mastering",
    price: 65,
    days: 2,
    rush: 50,
    summary: "Loudness, tone, and a clean master on a finished stereo mix.",
    includes: ["Stereo WAV in (24-bit preferred)", "Mastered WAV out", "2–3 revisions"],
  },
  {
    id: "vocal",
    category: "mix",
    name: "Vocal Mix",
    price: 125,
    days: 4,
    rush: 50,
    summary: "Lead vocal production over your beat, then a finished master.",
    includes: ["Vocal balance and effects", "Mastered stereo WAV", "2–3 revisions"],
  },
  {
    id: "stem",
    category: "mix",
    name: "Full Mix+Master",
    price: 225,
    days: 7,
    rush: 50,
    summary: "A full mix from stems (Pro Tools–friendly WAVs), printed and mastered for release.",
    includes: ["Stem session mix", "Mastered WAV print", "2–3 revisions"],
  },
];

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
}: Props) {
  const home = variant === "home";
  const bookMix = MIX_MASTER_CARD_IDS.map((id) => PACKAGES.find((pkg) => pkg.id === id)).filter(
    (pkg): pkg is MixPackage => Boolean(pkg),
  );
  const leftItems = mixItems ?? (home ? HOME_MIX_COMPARE : bookMix);
  const rightItems = clipItems ?? (home ? [HOME_VIDEO_EDITING, ...CLIP_PACKAGES] : VIDEO_PACKAGES);

  return (
    <section id="compare-packages" className="scroll-mt-24" aria-labelledby="package-compare-heading">
      <div className="mb-5">
        <p className="micro-label">Compare</p>
        <h2
          id="package-compare-heading"
          className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl"
        >
          {home ? "Mix & master vs video editing" : "Mix & master vs video"}
        </h2>
        <p className="mt-2 hidden max-w-xl text-sm leading-6 text-[#94A3B8] md:block">
          Flat rates before you book — pick a column, then continue to the form.
        </p>
        <p className="mt-2 text-sm leading-6 text-[#94A3B8] md:hidden">Pick a package, then book.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <CompareColumn
          eyebrow="Mixing & Mastering"
          items={leftItems}
          selectedId={selectedId}
          onSelect={onSelect}
        />
        <CompareColumn
          eyebrow={home ? "Video Editing" : "Video"}
          items={rightItems}
          selectedId={selectedId}
          onSelect={onSelect}
          accent
          featuredId={home ? "edit-grade" : undefined}
        />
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
}: {
  eyebrow: string;
  items: MixPackage[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  accent?: boolean;
  featuredId?: string;
}) {
  return (
    <GlassGlint
      className={cx(
        "studio-offer-card editorial-card rounded-2xl p-4 sm:p-5",
        accent && "shadow-[0_0_32px_rgba(225,29,46,0.12)]",
      )}
    >
      <StudioPhotoBackdrop
        src={eyebrow.toLowerCase().includes("mix") ? STUDIO_IMAGES.mixMaster : STUDIO_IMAGES.videoEditing}
        hoverZoom
      />
      <p className="micro-label">{eyebrow}</p>
      <LayoutGroup id={`package-tier-${eyebrow}`}>
        <ul className="mt-4 space-y-2">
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
                    featured ? "px-3.5 py-4" : "px-3 py-3",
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
                        "mt-0.5 hidden leading-5 text-[#94A3B8] md:block",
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
                    {money(item.price)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </LayoutGroup>
    </GlassGlint>
  );
}
