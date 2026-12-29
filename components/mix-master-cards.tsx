"use client";

import { useState } from "react";
import {
  ALBUM_MIXED_STEMS_MAX_TRACKS,
  ALBUM_MIXED_STEMS_MIN_TRACKS,
  MIX_BUNDLE_NOTE_COPY,
  MIX_BUNDLE_PACKAGES,
  MIX_MASTER_CARD_IDS,
  MIXED_STEMS_FEE_PER_TRACK,
  PACKAGES,
  clampAlbumMixedStemsTracks,
  isMixMasterBundleId,
  mixMasterBundleChoices,
  mixMasterParentId,
  mixMasterTurnaroundLabel,
  mixedStemsFeeDollars,
  mixedStemsTrackCount,
  packageOffersMixedStems,
  visiblePackageIncludes,
} from "@/lib/catalog";
import { cx, money } from "@/lib/format";
import { resolvePackagePrice } from "@/lib/pricing";
import type { SiteSettings } from "@/lib/site-cms";
import type { MixPackage } from "@/lib/types";
import { SalePrice } from "@/components/sale-price";

function findPackage(packages: MixPackage[], id: string) {
  return packages.find((pkg) => pkg.id === id) ?? PACKAGES.find((pkg) => pkg.id === id) ?? MIX_BUNDLE_PACKAGES.find((pkg) => pkg.id === id) ?? null;
}

function MixedStemsAddon({
  packageId,
  checked,
  albumTracks,
  onCheckedChange,
  onAlbumTracksChange,
  idPrefix,
}: {
  packageId: string;
  checked: boolean;
  albumTracks: number;
  onCheckedChange: (next: boolean) => void;
  onAlbumTracksChange: (next: number) => void;
  idPrefix: string;
}) {
  if (!packageOffersMixedStems(packageId)) return null;
  const tracks = mixedStemsTrackCount(packageId, albumTracks);
  const fee = mixedStemsFeeDollars(packageId, true, albumTracks);
  const album = mixMasterParentId(packageId) === "album";
  return (
    <div className="mt-3 rounded-xl border border-white/12 bg-black/25 px-3 py-2.5">
      <label className="flex items-start gap-3 text-sm text-[#F8FAFC]" htmlFor={`${idPrefix}-stems`}>
        <input
          id={`${idPrefix}-stems`}
          type="checkbox"
          checked={checked}
          onChange={(event) => onCheckedChange(event.target.checked)}
          className="mt-1 h-4 w-4 accent-[#E11D2E]"
        />
        <span>
          Individual mixed stems
          <span className="mt-0.5 block text-xs text-[#F8FAFC]">
            +{money(fee)}
            {tracks > 1 ? ` · ${money(MIXED_STEMS_FEE_PER_TRACK)} × ${tracks} tracks` : " per track"}
          </span>
        </span>
      </label>
      {album ? (
        <label className="mt-2 block text-xs text-[#F8FAFC]" htmlFor={`${idPrefix}-tracks`}>
          Album tracks
          <input
            id={`${idPrefix}-tracks`}
            type="number"
            min={ALBUM_MIXED_STEMS_MIN_TRACKS}
            max={ALBUM_MIXED_STEMS_MAX_TRACKS}
            value={albumTracks}
            onChange={(event) => onAlbumTracksChange(clampAlbumMixedStemsTracks(event.target.value))}
            className="mt-1 block w-24 rounded-md border border-white/15 bg-black/40 px-2 py-1.5 text-sm text-white"
          />
        </label>
      ) : null}
    </div>
  );
}

export function MixMasterCards({
  packages,
  selectedId,
  onSelect,
  settings,
  nowMs,
  mixedStems,
  albumTracks,
  onMixedStemsChange,
  onAlbumTracksChange,
}: {
  packages: MixPackage[];
  selectedId: string;
  onSelect: (id: string) => void;
  settings: SiteSettings;
  nowMs: number;
  mixedStems: boolean;
  albumTracks: number;
  onMixedStemsChange: (next: boolean) => void;
  onAlbumTracksChange: (next: number) => void;
}) {
  const selectedParent = mixMasterParentId(selectedId);
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {MIX_MASTER_CARD_IDS.map((tierId) => {
        const tier = findPackage(packages, tierId);
        if (!tier) return null;
        const choices = mixMasterBundleChoices(tierId);
        const active = selectedParent === tierId;
        const activeChoiceId = active ? (isMixMasterBundleId(selectedId) ? selectedId : tierId) : tierId;
        const pricedPackage = findPackage(packages, activeChoiceId) ?? tier;
        const priced = resolvePackagePrice(pricedPackage, settings, nowMs);
        const stemsFee = active ? mixedStemsFeeDollars(activeChoiceId, mixedStems, albumTracks) : 0;
        const expanded = Boolean(openIds[tierId]);
        const included = visiblePackageIncludes(
          active && isMixMasterBundleId(selectedId) ? pricedPackage.includes : tier.includes,
        );

        return (
          <article
            key={tierId}
            className={cx(
              "editorial-card rounded-2xl border bg-white/[0.03] p-4 text-left backdrop-blur-xl sm:p-5",
              active ? "is-selected" : "border-white/[0.1]",
              tierId === "album" && "sm:col-span-2",
            )}
          >
            <button type="button" onClick={() => onSelect(active ? activeChoiceId : tierId)} className="w-full text-left">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={cx("font-display text-base font-bold tracking-[-0.02em] text-white", active && "text-[#E11D2E]")}>
                    {tier.name}
                  </p>
                  <p className="mt-1 text-sm leading-5 text-[#F8FAFC]">{tier.summary}</p>
                </div>
                <div className="shrink-0 text-right font-display text-lg font-bold tracking-tight text-[#E11D2E]">
                  <SalePrice priced={priced} amountClassName="font-display text-lg font-bold text-[#E11D2E]" />
                  {stemsFee > 0 ? (
                    <span className="mt-0.5 block text-xs font-semibold text-[#F8FAFC]">+{money(stemsFee)} stems</span>
                  ) : null}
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
                    const singlePrice = resolvePackagePrice(tier, settings, nowMs).amount;
                    const liveSave =
                      choice.tracks === 1
                        ? null
                        : Math.round(singlePrice * choice.tracks - choicePrice.amount);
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
                          <span className="block text-sm font-semibold">{choice.label}</span>
                          {liveSave != null && liveSave > 0 ? (
                            <span className="mt-0.5 block text-xs text-[#F8FAFC]">
                              save {money(liveSave)}
                              {choice.percent ? `, ${choice.percent}% off` : ""}
                            </span>
                          ) : null}
                          {packageOffersMixedStems(choice.packageId) ? (
                            <span className="mt-0.5 block text-xs text-[#F8FAFC]">
                              stems +{money(mixedStemsFeeDollars(choice.packageId, true, albumTracks))}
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

            <MixedStemsAddon
              packageId={activeChoiceId}
              checked={active && mixedStems}
              albumTracks={albumTracks}
              idPrefix={`card-${tierId}`}
              onCheckedChange={(next) => {
                if (!active) onSelect(activeChoiceId);
                onMixedStemsChange(next);
              }}
              onAlbumTracksChange={onAlbumTracksChange}
            />

            <button
              type="button"
              className="mt-3 text-sm font-semibold text-[#F8FAFC] underline decoration-white/40 underline-offset-4"
              aria-expanded={expanded}
              onClick={() => setOpenIds((prev) => ({ ...prev, [tierId]: !prev[tierId] }))}
            >
              What&apos;s included?
            </button>
            {expanded ? (
              <div className="mt-3 space-y-3">
                <ul className="space-y-2 text-sm leading-6 text-[#F8FAFC]">
                  {included.map((line) => (
                    <li key={line} className="flex gap-2">
                      <span className="mt-0.5 text-[#E11D2E]" aria-hidden="true">
                        ✓
                      </span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
                {packageOffersMixedStems(activeChoiceId) ? (
                  <MixedStemsAddon
                    packageId={activeChoiceId}
                    checked={active && mixedStems}
                    albumTracks={albumTracks}
                    idPrefix={`included-${tierId}`}
                    onCheckedChange={(next) => {
                      if (!active) onSelect(activeChoiceId);
                      onMixedStemsChange(next);
                    }}
                    onAlbumTracksChange={onAlbumTracksChange}
                  />
                ) : null}
              </div>
            ) : null}

            <p className="mt-3 text-xs text-[#F8FAFC]">
              <span className="block">Standard: {mixMasterTurnaroundLabel(pricedPackage)}</span>
              <span className="block">Rush: (+{money(pricedPackage.rush)})</span>
            </p>
          </article>
        );
      })}
    </div>
  );
}
