"use client";

import { useState } from "react";
import Link from "next/link";
import { MEMBER_TIERS } from "@/lib/catalog";
import { cx, money } from "@/lib/format";
import { ghostButton, primaryButton } from "@/components/ui";

export function MembersView() {
  const [note, setNote] = useState("");

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">Memberships</p>
      <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground">Members</h1>
      <p className="mt-2 max-w-2xl text-sm text-secondary">
        Two monthly seats. Both include a Discord role. VIP is the better value if you release more than a song or two.
      </p>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {MEMBER_TIERS.map((tier) => (
          <article
            key={tier.id}
            className={cx("border border-line bg-panel", tier.best && "border-t-2 border-t-gold")}
          >
            <div className="border-b border-line px-5 py-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-semibold text-foreground">{tier.name}</h2>
                {tier.best ? (
                  <span className="rounded-md bg-gold px-2 py-1 text-[11px] font-bold tracking-wide text-ink uppercase">
                    Best Value
                  </span>
                ) : null}
              </div>
              <p className="mt-2 font-display text-3xl text-foreground">
                {money(tier.price)}
                <span className="text-base font-sans font-medium text-muted">/mo</span>
              </p>
              <p className="mt-2 text-sm text-secondary">{tier.tagline}</p>
            </div>
            <ul className="space-y-2 px-5 py-4 text-sm text-secondary">
              {tier.perks.map((perk) => (
                <li key={perk} className="flex gap-2 border-b border-line-soft pb-2 last:border-b-0 last:pb-0">
                  <span className="text-gold">✓</span>
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
            <div className="px-5 pb-5">
              <button
                type="button"
                className={cx(tier.best ? primaryButton : ghostButton, "w-full")}
                onClick={() =>
                  setNote(
                    `${tier.name} checkout is stubbed in this local build. Add the Stripe price and secret key from .env.example before charging ${money(tier.price)} per month. Discord role on payment: ${tier.discordRole}.`,
                  )
                }
              >
                Join {tier.name}
              </button>
            </div>
          </article>
        ))}
      </div>
      {note ? <p className="mt-4 border border-line bg-panel px-4 py-3 text-sm leading-6 text-secondary">{note}</p> : null}
      <Link href="/members/vault" className={cx(ghostButton, "mt-6")}>
        Preview the member vault
      </Link>
    </div>
  );
}
