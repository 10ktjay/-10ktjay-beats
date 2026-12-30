"use client";

import { useState } from "react";
import {
  MIX_BUNDLE_NOTE_COPY,
  MIX_MASTER_CARD_IDS,
  isMixMasterBundleId,
  mixMasterBundleChoices,
  mixMasterParentId,
  mixMasterTurnaroundLabel,
  packageRushLines,
  visiblePackageIncludes,
} from "@/lib/catalog";
import { cx, money } from "@/lib/format";
import { resolvePackagePrice } from "@/lib/pricing";
import type { SiteSettings } from "@/lib/site-cms";
import type { MixPackage } from "@/lib/types";
import { SalePrice } from "@/components/sale-price";
import { CardDepositTerms, PromoBadge, SaveBadge } from "@/components/studio/shared";
import { PopularBadge } from "@/components/ui";
import { saveBadgeAmount, type StudioPolicy } from "@/lib/studio/config";

function findPackage(packages: MixPackage[], id: string) {
  return packages.find((pkg) => pkg.id === id) ?? null;
}

export function MixMasterCards({
  packages,
  selectedId,
  onSelect,
  settings,
  nowMs,
  popularIds,
  policy,
}: {
  popularIds: string[];
  policy: StudioPolicy;
  packages: MixPackage[];
  selectedId: string;
  onSelect: (id: string) => void;
  settings: SiteSettings;
  nowMs: number;
}) {
  const selectedParent = mixMasterParentId(selectedId);
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {MIX_MASTER_CARD_IDS.map((tierId) => {
        const single = findPackage(packages, tierId);
        const choices = mixMasterBundleChoices(tierId).filter((choice) => findPackage(packages, choice.packageId));
        const tier = single ?? (choices[0] ? findPackage(packages, choices[0].packageId) : null);
        if (!tier) return null;
        const active = selectedParent === tierId && Boolean(findPackage(packages, selectedId));
        const activeChoiceId = active ? selectedId : tier.id;
        const pricedPackage = findPackage(packages, activeChoiceId) ?? tier;
        const priced = resolvePackagePrice(pricedPackage, settings, nowMs);
        const expanded = Boolean(openIds[tierId]);
        const included = visiblePackageIncludes(
          active && isMixMasterBundleId(selectedId) ? pricedPackage.includes : tier.includes,
        ).map((line) => line.replaceAll("90 days", "30 days"));
        const rush = packageRushLines(mixMasterTurnaroundLabel(pricedPackage), pricedPackage.rush);
        const singlePrice = single ? resolvePackagePrice(single, settings, nowMs).amount : 0;
        const activeChoice = choices.find((choice) => choice.packageId === activeChoiceId);
        const computedSave =
          activeChoice && activeChoice.tracks > 1 && singlePrice > 0
            ? Math.round(singlePrice * activeChoice.tracks - priced.amount)
            : priced.onSale
              ? priced.regular - priced.amount
              : null;
        const save = saveBadgeAmount(pricedPackage.saveBadge, computedSave);

        return (
          <article
            key={tierId}
            className={cx(
              "editorial-card rounded-2xl border bg-white/[0.03] p-4 text-left backdrop-blur-xl sm:p-5",
              active ? "is-selected" : "border-white/[0.1]",
              tierId === "album" && "sm:col-span-2",
            )}
          >
            <button type="button" onClick={() => onSelect(activeChoiceId)} className="w-full text-left">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={cx("font-display text-base font-bold tracking-[-0.02em] text-white", active && "text-[#E11D2E]")}>
                    {tier.name}
                  </p>
                  {popularIds.includes(pricedPackage.id) || save || pricedPackage.promoBadge ? (
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {popularIds.includes(pricedPackage.id) ? <PopularBadge /> : null}
                      <SaveBadge amount={save} />
                      <PromoBadge label={pricedPackage.promoBadge} />
                    </span>
                  ) : null}
                  <p className="mt-1 text-sm leading-5 text-[#F8FAFC]">{tier.summary}</p>
                </div>
                <div className="shrink-0 text-right font-display text-lg font-bold tracking-tight text-[#E11D2E]">
                  <SalePrice priced={priced} amountClassName="font-display text-lg font-bold text-[#E11D2E]" />
                </div>
              </div>
            </button>

            {choices.length ? (
              <div className="mt-3">
                <div className="grid gap-2" role="group" aria-label={`${tier.name} bundle`}>
                  {choices.map((choice) => {
                    const choicePackage = findPackage(packages, choice.packageId);
                    const choicePrice = resolvePackagePrice(choicePackage ?? tier, settings, nowMs);
                    const selected = active && activeChoiceId === choice.packageId;
                    const full = singlePrice * choice.tracks;
                    const computed = choice.tracks === 1 || !full ? null : Math.round(full - choicePrice.amount);
                    const liveSave = choice.tracks === 1 ? null : saveBadgeAmount(choicePackage?.saveBadge, computed);
                    const percent = liveSave && full > 0 && choicePackage?.saveBadge == null ? Math.round((liveSave / full) * 100) : 0;
                    return (
                      <button
                        key={choice.packageId}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onSelect(choice.packageId)}
                        className={cx(
                          "flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left",
                          selected
                            ? "border-[#E11D2E] bg-[#E11D2E]/10 text-white"
                            : "border-white/12 bg-black/25 text-[#F8FAFC] hover:border-[#E11D2E]/40",
                        )}
                      >
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold">
                            {choice.label} <PromoBadge label={choice.tracks > 1 ? choicePackage?.promoBadge : undefined} />
                          </span>
                          {liveSave != null && liveSave > 0 ? (
                            <span className="mt-0.5 block text-xs text-[#F8FAFC]">
                              save {money(liveSave)}
                              {percent ? `, ${percent}% off` : ""}
                            </span>
                          ) : null}
                        </span>
                        <span className="shrink-0 font-display text-sm font-bold text-[#E11D2E]">{money(choicePrice.amount)}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs leading-5 text-[#F8FAFC]">{MIX_BUNDLE_NOTE_COPY}</p>
              </div>
            ) : null}

            <button
              type="button"
              className="mt-3 text-sm font-semibold text-[#F8FAFC] underline decoration-white/40 underline-offset-4"
              aria-expanded={expanded}
              onClick={() => setOpenIds((prev) => ({ ...prev, [tierId]: !prev[tierId] }))}
            >
              What&apos;s included?
            </button>
            {expanded ? (
              <ul className="mt-3 space-y-2 text-sm leading-6 text-[#F8FAFC]">
                {included.map((line) => (
                  <li key={line} className="flex gap-2">
                    <span className="mt-0.5 text-[#E11D2E]" aria-hidden="true">
                      ✓
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            ) : null}

            <p className="mt-3 text-xs text-[#F8FAFC]">
              <span className="block">{rush.standard}</span>
              <span className="block">{rush.rush}</span>
              {pricedPackage.revisionsLabel ? <span className="block">Revisions: {pricedPackage.revisionsLabel}</span> : null}
            </p>
            <CardDepositTerms price={priced.amount} policy={policy} />
          </article>
        );
      })}
    </div>
  );
}
