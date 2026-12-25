import Link from "next/link";
import {
  DISCORD_CHANNELS,
  DISCORD_INVITE_URL,
  PATREON_FREE_PARTICIPATION_NOTE,
  PATREON_URL,
  SITE_BOOKING_NOTE,
} from "@/lib/community";
import { StudioHeaderShell } from "@/components/studio-photo-backdrop";
import { STUDIO_IMAGES } from "@/lib/studio-images";
import { ghostButton, primaryButton } from "@/components/ui";
import { PatreonTierCards } from "@/components/patreon-tier-cards";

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
      <p className="mt-3 max-w-2xl text-sm leading-6 text-secondary">{PATREON_FREE_PARTICIPATION_NOTE}</p>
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

      <PatreonTierCards className="mt-6" />

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/vault" className={ghostButton}>
          Preview the vault
        </Link>
        <Link href="/react" className={ghostButton}>
          Submit on Reactions
        </Link>
      </div>
    </div>
  );
}
