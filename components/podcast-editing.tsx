"use client";

import { Fragment, type ReactNode } from "react";
import { packageRushLines, RUSH_TURNAROUND_COPY } from "@/lib/catalog";
import { RUSH_DISPLAY_DEFAULT, type StudioPolicy, type StudioPublicConfig } from "@/lib/studio/config";
import { AddonBadges, AddonMeta, CardDepositTerms, PromoBadge } from "@/components/studio/shared";
import { cx, money, moneyClassName } from "@/lib/format";
import {
  PODCAST_GROUPS,
  podcastAllowsQueueSkip,
  podcastAllowsRush,
  podcastBookingName,
  podcastFeatures,
  podcastRevisionsLabel,
  podcastSavingsLabel,
  podcastTurnaroundLabel,
  toCents,
  type PodcastChecklistItem,
  type PublicPodcastCatalog,
  type PublicPodcastTier,
} from "@/lib/podcast";
import { PopularBadge } from "@/components/ui";

export function PodcastCards({
  catalog,
  policy,
  samples,
  selectedId,
  onSelect,
  clipPacks,
  onSelectClipPack,
}: {
  catalog: PublicPodcastCatalog;
  policy: StudioPolicy;
  samples?: ReactNode;
  selectedId: string;
  onSelect: (id: string) => void;
  clipPacks: Array<{ id: string; label: string; price: number }>;
  onSelectClipPack: (id: string) => void;
}) {
  return (
    <div className="mt-8">
      <h2 className="font-display text-lg font-semibold text-white">Podcast Editing</h2>
      {catalog.settings.intro ? (
        <p className="mt-1 max-w-3xl text-sm leading-6 text-[#F8FAFC]">{catalog.settings.intro}</p>
      ) : null}
      {samples}

      {catalog.tiers.length === 0 ? (
        <p className="mt-6 text-sm text-[#F8FAFC]">
          Podcast Editing is not taking bookings right now.{" "}
          <a href="#contact" className="font-semibold underline underline-offset-4">
            Contact the studio
          </a>
          .
        </p>
      ) : null}

      {PODCAST_GROUPS.map((group) => {
        const tiers = catalog.tiers.filter((item) => item.group === group.id);
        if (!tiers.length) return null;
        return (
          <section key={group.id} className="mt-6" aria-labelledby={`podcast-${group.id}-heading`}>
            <h3
              id={`podcast-${group.id}-heading`}
              className="text-sm font-semibold tracking-wide text-gold uppercase"
            >
              {group.heading}
            </h3>
            {group.note ? <p className="mt-1 text-sm text-[#F8FAFC]">{group.note}</p> : null}
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {tiers.map((item) => (
                <PodcastCard
                  key={item.id}
                  item={item}
                  active={item.id === selectedId}
                  rushFee={podcastAllowsRush(item, catalog.settings) ? item.rush : 0}
                  onSelect={onSelect}
                  policy={policy}
                />
              ))}
            </div>
          </section>
        );
      })}

      {clipPacks.length ? (
        <p className="mt-4 text-sm leading-6 text-[#F8FAFC]">
          Want vertical podcast clips for Reels, TikTok, and Shorts? See the{" "}
          {clipPacks.map((pack, index) => (
            <Fragment key={pack.id}>
              {index > 0 ? " / " : ""}
              <button
                type="button"
                onClick={() => onSelectClipPack(pack.id)}
                className="font-semibold text-white underline decoration-[#E11D2E] underline-offset-4 hover:text-[#FF8FA3]"
              >
                {pack.label} ({money(pack.price)})
              </button>
            </Fragment>
          ))}{" "}
          {clipPacks.length > 1 ? "packs" : "pack"} in Video &amp; clips.
        </p>
      ) : null}
    </div>
  );
}

function PodcastCard({
  item,
  active,
  rushFee,
  onSelect,
  policy,
}: {
  policy: StudioPolicy;
  item: PublicPodcastTier;
  active: boolean;
  rushFee: number;
  onSelect: (id: string) => void;
}) {
  const features = podcastFeatures(item.description);
  const savings = item.savings ?? (item.regularPrice != null && !item.hideSaveBadge ? (toCents(item.regularPrice) - toCents(item.price)) / 100 : null);
  const lines = packageRushLines(podcastTurnaroundLabel(item), rushFee);
  const showCompare =
    item.savingsMode === "auto" &&
    item.savings != null &&
    item.compareAt != null &&
    toCents(item.compareAt) - toCents(item.price) === toCents(item.savings);

  return (
    <button
      type="button"
      data-podcast-tier={item.id}
      aria-pressed={active}
      aria-label={`${podcastBookingName(item)}, ${money(item.price)}`}
      aria-describedby={`${item.id}-detail`}
      onClick={() => onSelect(item.id)}
      className={cx(
        "editorial-card flex h-full w-full cursor-pointer flex-col rounded-2xl border bg-white/[0.03] p-4 text-left backdrop-blur-xl sm:p-5",
        active ? "is-selected" : "border-white/[0.1]",
      )}
    >
      <span className="flex w-full items-start justify-between gap-3">
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <span
            className={cx(
              "font-display text-base font-bold tracking-[-0.02em]",
              active ? "text-[#E11D2E]" : "text-white",
            )}
          >
            {item.title}
          </span>
          {item.popular ? <PopularBadge /> : null}
          {savings != null ? (
            <span className="inline-flex items-center rounded-full border border-[#E11D2E]/45 bg-[#E11D2E]/15 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.08em] text-[#FF8FA3] uppercase">
              Save ${podcastSavingsLabel(savings)}
            </span>
          ) : null}
          <PromoBadge label={item.promoBadge} />
        </span>
        <span className={cx("shrink-0 text-right font-display text-lg font-bold text-[#E11D2E]", moneyClassName)}>
          {item.regularPrice != null ? (
            <span className="mr-2 text-sm font-medium text-muted line-through decoration-white/35">{money(item.regularPrice)}</span>
          ) : null}
          {money(item.price)}
        </span>
      </span>
      <span id={`${item.id}-detail`} className="flex w-full flex-1 flex-col">
        {showCompare && item.compareAt != null ? (
          <span className="mt-1 block text-xs text-[#F8FAFC]">
            vs <span className="line-through decoration-white/50">{money(item.compareAt)}</span> booked separately
          </span>
        ) : null}
        <span className="mt-3 mb-3 block space-y-1.5 text-sm leading-5 text-[#F8FAFC]">
          {[...features, item.revisionsLabel || podcastRevisionsLabel(item.revisions)].map((line, index) => (
            <span key={`${index}-${line}`} className="flex gap-2">
              <span className="text-[#E11D2E]" aria-hidden="true">
                ✓
              </span>
              <span>{line}</span>
            </span>
          ))}
        </span>
        <span className="mt-auto block text-xs leading-5 text-[#F8FAFC]">
          <span className="block">{lines.standard}</span>
          {lines.rush ? <span className="block">{lines.rush}</span> : null}
          <CardDepositTerms price={item.price} policy={policy} />
        </span>
      </span>
    </button>
  );
}

function ChecklistItems({ items, className }: { items: PodcastChecklistItem[]; className: string }) {
  return (
    <ul className={cx("mt-3 space-y-2 text-sm leading-6 text-secondary", className)}>
      {items.map((item, index) => (
        <li key={index}>
          {item.label ? <span className="font-semibold text-white">{item.label}: </span> : null}
          {item.text}
        </li>
      ))}
    </ul>
  );
}

export function PodcastChecklist({ items }: { items: PodcastChecklistItem[] }) {
  if (!items.length) return null;
  return (
    <div className="mt-8 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 backdrop-blur-xl sm:p-5">
      <h2 className="hidden font-display text-lg font-bold tracking-[-0.02em] text-white md:block">Prep checklist</h2>
      <ChecklistItems items={items} className="hidden md:block" />
      <details className="md:hidden">
        <summary className="cursor-pointer font-display text-lg font-bold tracking-[-0.02em] text-white">
          Prep checklist
        </summary>
        <ChecklistItems items={items} className="" />
      </details>
    </div>
  );
}

export function PodcastAddons({
  catalog,
  addons,
  selected,
  queueSkipSelected,
  onToggleQueueSkip,
  rushSelected,
  onToggleRush,
}: {
  catalog: PublicPodcastCatalog;
  addons: StudioPublicConfig["addons"];
  selected: PublicPodcastTier;
  queueSkipSelected: boolean;
  onToggleQueueSkip: () => void;
  rushSelected: boolean;
  onToggleRush: () => void;
}) {
  const { settings, tiers } = catalog;
  const skip = addons["queue-skip"];
  const rush = addons.rush;
  const showSkip = tiers.some((item) => podcastAllowsQueueSkip(item, settings));
  const rushFees = tiers.filter((item) => podcastAllowsRush(item, settings)).map((item) => item.rush);
  if (!showSkip && !rushFees.length) return null;

  const skipAllowed = podcastAllowsQueueSkip(selected, settings);
  const rushAllowed = podcastAllowsRush(selected, settings);
  const low = Math.min(...rushFees);
  const high = Math.max(...rushFees);
  const range = low === high ? `+${money(low)}` : `+${money(low)} to +${money(high)}`;
  const cardClass = (on: boolean) =>
    cx(
      "editorial-card rounded-2xl border bg-white/[0.03] p-4 text-left backdrop-blur-xl disabled:cursor-not-allowed disabled:opacity-60 sm:p-5",
      on ? "is-selected" : "border-white/[0.1]",
    );

  return (
    <div className="mt-8 grid gap-3 sm:grid-cols-2">
      {showSkip ? (
        <button
          type="button"
          onClick={onToggleQueueSkip}
          disabled={!skipAllowed}
          aria-pressed={queueSkipSelected}
          className={cardClass(queueSkipSelected)}
        >
          <span className="flex items-start justify-between gap-3">
            <span className="block">
              <span className="block font-display text-base font-bold tracking-[-0.02em] text-white">{skip.title}</span>
              <AddonBadges addon={skip} />
              <span className="mt-1 block text-sm leading-5 text-[#F8FAFC]">
                {skipAllowed ? skip.description : "Not available on the selected package."}
              </span>
              <AddonMeta addon={skip} />
            </span>
            <span className={cx("shrink-0 font-display text-lg font-bold text-[#E11D2E]", moneyClassName)}>
              {money(catalog.queueSkipFee)}
            </span>
          </span>
        </button>
      ) : null}
      {rushFees.length ? (
        <button
          type="button"
          onClick={onToggleRush}
          disabled={!rushAllowed}
          aria-pressed={rushSelected}
          className={cardClass(rushSelected)}
        >
          <span className="flex items-start justify-between gap-3">
            <span className="block">
              <span className="block font-display text-base font-bold tracking-[-0.02em] text-white">
                {rush.title}
              </span>
              <AddonBadges addon={rush} regular={rush.price ?? RUSH_DISPLAY_DEFAULT} current={rushAllowed ? selected.rush : low} />
              <span className="mt-1 block text-sm leading-5 text-[#F8FAFC]">
                {rush.description !== RUSH_TURNAROUND_COPY ? rush.description : <>Separate add-on. {low === high ? `${range}.` : `Fees vary by tier and length (${range}).`}
                {showSkip
                  ? " Does not replace Queue Skip. Select both for front-of-line intake and faster delivery."
                  : ""}</>}
              </span>
              <AddonMeta addon={rush} />
            </span>
            <span className={cx("shrink-0 text-right font-display text-sm font-bold text-[#E11D2E]", moneyClassName)}>
              {rushAllowed ? `+${money(selected.rush)}` : "—"}
              <span className="mt-1 block text-xs font-semibold text-[#F8FAFC]">
                {rushAllowed ? "Selected tier" : "Not on this tier"}
              </span>
            </span>
          </span>
        </button>
      ) : null}
    </div>
  );
}
