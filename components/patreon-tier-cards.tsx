"use client";

import { useState } from "react";
import { PATREON_TIERS, PATREON_URL } from "@/lib/community";
import type { PatreonTier } from "@/lib/types";
import { cx, money } from "@/lib/format";
import { StudioPhotoBackdrop } from "@/components/studio-photo-backdrop";
import { STUDIO_IMAGES } from "@/lib/studio-images";
import { ghostButton, primaryButton, PopularBadge } from "@/components/ui";

function mentionsPodcast(tier: PatreonTier) {
  const haystack = [tier.tagline, tier.details ?? "", ...(tier.perks ?? [])].join(" ").toLowerCase();
  return haystack.includes("podcast");
}

export function PatreonTierCards({
  className,
  tiers = PATREON_TIERS,
}: {
  className?: string;
  tiers?: PatreonTier[];
}) {
  return (
    <div className={cx("grid gap-4 sm:grid-cols-2 xl:grid-cols-4", className)}>
      {tiers.map((tier) => (
        <PatreonTierCard key={tier.id} tier={tier} />
      ))}
    </div>
  );
}

function PatreonTierCard({ tier }: { tier: PatreonTier }) {
  const isFree = tier.id === "free";
  const [open, setOpen] = useState(false);
  const secondary = tier.details ? (
    <p className="relative z-[1] flex-1 px-5 py-5 text-sm leading-6 text-white/85">{tier.details}</p>
  ) : (
    <ul className="relative z-[1] flex-1 space-y-3 px-5 py-5 text-sm text-zinc-200">
      {tier.perks.map((perk) => (
        <li key={perk} className="flex gap-2">
          <span className="text-[#E11D2E]" aria-hidden="true">
            ✓
          </span>
          <span className="text-white/85">{perk}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <article
      className={cx(
        "relative flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1 backdrop-blur-xl",
        mentionsPodcast(tier) && "studio-header-card",
        isFree && "border-[#C81D48]/45",
        tier.best && "border-[#C81D48] shadow-[0_0_28px_rgba(158,16,50,0.25)]",
      )}
    >
      {mentionsPodcast(tier) ? <StudioPhotoBackdrop src={STUDIO_IMAGES.storyTimes} hoverZoom /> : null}
      <div className="border-b border-white/10 px-5 py-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold text-white">{tier.title ?? tier.name}</h2>
          {tier.best ? <PopularBadge /> : null}
        </div>
        {tier.limited ? (
          <p className="mt-2 text-[11px] font-semibold tracking-wide text-[#C81D48] uppercase">
            {tier.limited}
          </p>
        ) : null}
        {tier.title ? null : (
          <p className="mt-3 font-display text-3xl text-white">
            {money(tier.price)}
            <span className="text-base font-sans font-medium text-muted">/month</span>
          </p>
        )}
        <p className="mt-2 hidden text-sm text-[#D1D5DB] md:block">{tier.tagline}</p>
        <p className="mt-2 line-clamp-2 text-sm text-[#D1D5DB] md:hidden">{tier.tagline}</p>
      </div>
      <div className="hidden md:contents">{secondary}</div>
      <div className="relative z-[1] md:hidden">
        <button
          type="button"
          className="px-5 pt-3 text-left text-xs font-semibold tracking-wide text-[#E11D2E] uppercase"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >
          {open ? "See less" : "See more"}
        </button>
        {open ? secondary : null}
      </div>
      <div className="px-5 pb-5">
        <a
          href={PATREON_URL}
          target="_blank"
          rel="noreferrer"
          className={cx(isFree || tier.best ? primaryButton : ghostButton, "w-full")}
        >
          {tier.cta ?? `Join ${tier.name} on Patreon`}
        </a>
        {isFree ? (
          <p className="mt-2 text-center text-[11px] text-zinc-300">No paid membership required</p>
        ) : (
          <p className="mt-2 text-center text-[11px] text-zinc-300">Discord role: {tier.discordRole}</p>
        )}
      </div>
    </article>
  );
}
