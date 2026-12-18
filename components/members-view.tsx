"use client";

import { useState } from "react";
import Link from "next/link";
import { MEMBER_TIERS } from "@/lib/catalog";
import { cx, money } from "@/lib/format";
import { ghostButton, primaryButton } from "@/components/ui";

export function MembersView() {
  const [note, setNote] = useState("");

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <p className="text-xs font-semibold tracking-[0.22em] text-accent uppercase">Memberships</p>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Members</h1>
      <p className="mt-4 max-w-2xl text-sm leading-6 text-zinc-300 sm:text-base">
        Two monthly seats. Both include a Discord role. VIP is the best value if you are releasing more than a song
        or two.
      </p>
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        {MEMBER_TIERS.map((tier) => (
          <article
            key={tier.id}
            className={cx(
              "relative rounded-2xl border p-6",
              tier.best ? "border-accent bg-accent/10 shadow-[0_0_40px_rgba(245,158,11,0.12)]" : "border-white/10 bg-surface",
            )}
          >
            {tier.best ? (
              <span className="absolute top-4 right-4 rounded-full bg-accent px-2 py-1 text-[11px] font-bold tracking-wide text-black uppercase">
                Best Value
              </span>
            ) : null}
            <h2 className="font-display text-3xl font-semibold">{tier.name}</h2>
            <p className="mt-2 font-display text-4xl">
              {money(tier.price)}
              <span className="text-base font-sans font-medium text-muted">/mo</span>
            </p>
            <p className="mt-3 text-sm leading-6 text-zinc-300">{tier.tagline}</p>
            <ul className="mt-5 space-y-2 text-sm text-zinc-200">
              {tier.perks.map((perk) => (
                <li key={perk} className="flex gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span>{perk}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className={cx(tier.best ? primaryButton : ghostButton, "mt-6")}
              onClick={() =>
                setNote(
                  `${tier.name} checkout is stubbed in this local build. Add the Stripe price and secret key from .env.example before charging ${money(tier.price)} per month. Discord role on payment: ${tier.discordRole}.`,
                )
              }
            >
              Join {tier.name}
            </button>
          </article>
        ))}
      </div>
      {note ? <p className="mt-4 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm leading-6 text-amber-100">{note}</p> : null}
      <Link href="/members/vault" className={cx(ghostButton, "mt-8")}>
        Preview the member vault
      </Link>
    </div>
  );
}
