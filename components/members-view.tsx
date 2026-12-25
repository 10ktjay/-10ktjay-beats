import Link from "next/link";
import {
  DISCORD_CHANNELS,
  DISCORD_INVITE_URL,
  PATREON_TIERS,
  PATREON_URL,
} from "@/lib/community";
import { cx, money } from "@/lib/format";
import { ghostButton, primaryButton, PopularBadge } from "@/components/ui";

export function MembersView() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">Community</p>
      <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground">
        Join 10K Underground
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-secondary">
        Free site accounts stay here for orders, downloads, and question tracking. Hangout tiers live on
        Patreon. Patreon has Join for free if you just want in.
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-secondary">
        Anyone can submit. Tory still dips into free submissions sometimes. Patreon members get first dibs
        and help pick what hits the stream and the voting ballot.
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-secondary">
        Beat leases, mixing/mastering, and video editing bookings stay on 10kundergroundmix.com.
      </p>

      <div className="mt-5 flex flex-wrap gap-3">
        <a href={PATREON_URL} target="_blank" rel="noreferrer" className={primaryButton}>
          Join on Patreon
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

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        {PATREON_TIERS.map((tier) => (
          <article
            key={tier.id}
            className={cx(
              "flex flex-col rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1 backdrop-blur-xl",
              tier.best && "border-[#C81D48] shadow-[0_0_28px_rgba(158,16,50,0.25)]",
            )}
          >
            <div className="border-b border-white/10 px-5 py-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-semibold text-white">{tier.name}</h2>
                {tier.best ? <PopularBadge /> : null}
              </div>
              {tier.limited ? (
                <p className="mt-2 text-[11px] font-semibold tracking-wide text-[#C81D48] uppercase">
                  {tier.limited}
                </p>
              ) : null}
              <p className="mt-3 font-display text-3xl text-white">
                {money(tier.price)}
                <span className="text-base font-sans font-medium text-muted">/month</span>
              </p>
              <p className="mt-2 text-sm text-[#D1D5DB]">{tier.tagline}</p>
            </div>
            <ul className="flex-1 space-y-3 px-5 py-5 text-sm text-[#D1D5DB]">
              {tier.perks.map((perk) => (
                <li key={perk} className="flex gap-2">
                  <span className="text-[#C81D48]" aria-hidden="true">
                    ✓
                  </span>
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
            <div className="px-5 pb-5">
              <a
                href={PATREON_URL}
                target="_blank"
                rel="noreferrer"
                className={cx(tier.best ? primaryButton : ghostButton, "w-full")}
              >
                Join {tier.name} on Patreon
              </a>
              <p className="mt-2 text-center text-[11px] text-muted">Discord role: {tier.discordRole}</p>
            </div>
          </article>
        ))}
      </div>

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
