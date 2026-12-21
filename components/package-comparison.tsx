"use client";

import { LayoutGroup, motion } from "framer-motion";
import { GlassGlint } from "@/components/glass-glint";
import { CLIP_PACKAGES, PACKAGES, clipPackSaveVsSingles } from "@/lib/catalog";
import { cx, money } from "@/lib/format";
import type { MixPackage } from "@/lib/types";
import { SavingsBadge } from "@/components/ui";

type Props = {
  mixItems?: MixPackage[];
  clipItems?: MixPackage[];
  selectedId?: string;
  onSelect?: (id: string) => void;
};

/** Side-by-side mix vs clip package hierarchy above the booking form. */
export function PackageComparison({
  mixItems = PACKAGES.slice(0, 3),
  clipItems = CLIP_PACKAGES,
  selectedId,
  onSelect,
}: Props) {
  return (
    <section id="compare-packages" className="scroll-mt-24" aria-labelledby="package-compare-heading">
      <div className="mb-5">
        <p className="micro-label">Compare</p>
        <h2
          id="package-compare-heading"
          className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl"
        >
          Mix &amp; master vs clips
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-[#94A3B8]">
          Flat rates before you book — pick a column, then continue to the form.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <CompareColumn
          eyebrow="Mixing & Mastering"
          items={mixItems}
          selectedId={selectedId}
          onSelect={onSelect}
        />
        <CompareColumn
          eyebrow="Video Clips"
          items={clipItems}
          selectedId={selectedId}
          onSelect={onSelect}
          accent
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
}: {
  eyebrow: string;
  items: MixPackage[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  accent?: boolean;
}) {
  return (
    <GlassGlint
      className={cx(
        "editorial-card rounded-2xl p-4 sm:p-5",
        accent && "shadow-[0_0_32px_rgba(225,29,46,0.12)]",
      )}
    >
      <p className="micro-label">{eyebrow}</p>
      <LayoutGroup id={`package-tier-${eyebrow}`}>
        <ul className="mt-4 space-y-2">
          {items.map((item) => {
            const active = item.id === selectedId;
            return (
              <li key={item.id} className="relative">
                <button
                  type="button"
                  onClick={() => onSelect?.(item.id)}
                  className={cx(
                    "relative z-[1] flex w-full items-start justify-between gap-3 rounded-xl border px-3 py-3 text-left transition",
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
                      <span className="block text-sm font-semibold text-white">{item.name}</span>
                      {(() => {
                        const save = clipPackSaveVsSingles(item);
                        return save != null ? <SavingsBadge amount={save} /> : null;
                      })()}
                    </span>
                    <span className="mt-0.5 block text-xs leading-5 text-[#94A3B8]">{item.summary}</span>
                  </span>
                  <span className="relative z-[1] shrink-0 font-display text-base font-bold tracking-tight text-[#E11D2E] tabular-nums">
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
