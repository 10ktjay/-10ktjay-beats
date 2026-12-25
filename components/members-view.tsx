import Link from "next/link";
import {
  DISCORD_CHANNELS,
  DISCORD_INVITE_URL,
  PATREON_TIERS,
  PATREON_URL,
  SITE_BOOKING_NOTE,
} from "@/lib/community";
import type { PatreonTier } from "@/lib/types";
import { StudioHeaderShell } from "@/components/studio-photo-backdrop";
import { STUDIO_IMAGES } from "@/lib/studio-images";
import { ghostButton, primaryButton } from "@/components/ui";
import { PatreonTierCards } from "@/components/patreon-tier-cards";

const FREE_PARTICIPATION_NOTE =
  "You don't need a paid membership to join or participate — Patreon has a free option too. Everyone gets access to submit and hang out.";

const MEMBERS_PATREON_TIERS: PatreonTier[] = PATREON_TIERS.map((tier) => {
  if (tier.id === "free") {
    return {
      ...tier,
      details:
        "Full access to join the community, hang out in Discord, watch public streams/drops, and submit beats, movies, TV shows, anime, reaction videos, Q&As, and anonymous stories. I still check free submissions too.",
    };
  }
  if (tier.id === "vault-access") {
    return {
      ...tier,
      tagline:
        "Hangout tier. Private Discord, watch parties, early beat previews, early podcast episodes, movie/TV talk. Anyone can submit.",
      perks: tier.perks.filter((perk) => perk !== "First dibs on beats, movies, reaction videos, Q&As & anon stories"),
    };
  }
  if (tier.id === "inner-circle") {
    return {
      ...tier,
      tagline:
        "Everything in Vault Access, plus the monthly WAV/loop stash on the 1st, full mix and edit breakdowns, uncut podcasts, and watch parties & Q&As.",
      perks: tier.perks.map((perk) => (perk === "Priority watch parties & Q&As" ? "Watch parties & Q&As" : perk)),
    };
  }
  if (tier.id === "studio-vip") {
    return {
      ...tier,
      tagline: "Everything in Inner Circle, plus a monthly site discount code and one track critique a month.",
      perks: tier.perks.filter(
        (perk) => perk !== "Top priority for all submissions" && perk !== "First dibs on booking slots",
      ),
    };
  }
  return tier;
});

export function MembersView() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <StudioHeaderShell src={STUDIO_IMAGES.studioOverview}>
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">Community</p>
      <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground">
        Join 10K Underground
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-secondary">
        Free site accounts stay here for orders, downloads, and question tracking. Hangout tiers live on
        Patreon. Join for free if you just want in — no paid membership required.
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-secondary">{FREE_PARTICIPATION_NOTE}</p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-secondary">{SITE_BOOKING_NOTE}</p>

      <div className="mt-5 flex flex-wrap gap-3">
        <a href={PATREON_URL} target="_blank" rel="noreferrer" className={primaryButton}>
          Join Patreon Free
        </a>
        <a href={DISCORD_INVITE_URL} target="_blank" rel="noreferrer" className={ghostButton}>
          Open Discord
        </a>
        <Link href="/account" className={ghostButton}>
          Free site account
        </Link>
      </div>

      <p className="mt-4 text-xs leading-5 text-muted">
        Discord: {DISCORD_CHANNELS.join(" · ")}
      </p>
      </StudioHeaderShell>

      <PatreonTierCards className="mt-6" tiers={MEMBERS_PATREON_TIERS} />

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/vault?tab=vault" className={ghostButton}>
          Preview the vault
        </Link>
        <Link href="/react" className={ghostButton}>
          Submit on Reactions
        </Link>
      </div>
    </div>
  );
}
