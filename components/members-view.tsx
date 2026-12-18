"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MEMBER_TIERS } from "@/lib/catalog";
import { tierActionLabel, type AccountTierId } from "@/lib/account-data";
import { STUDIO_EMAIL } from "@/lib/brand";
import { cx, money } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { ghostButton, primaryButton } from "@/components/ui";

export function MembersView() {
  const router = useRouter();
  const { user, openAuth, setTier } = useAuth();
  const [note, setNote] = useState("");

  async function onSelect(tierId: AccountTierId) {
    if (!user) {
      openAuth("signup", tierId);
      return;
    }
    if (user.tier === tierId) {
      setNote(`${tierId === "vip" ? "VIP" : tierId === "insider" ? "Insider" : "Free"} is already your current plan.`);
      return;
    }
    try {
      const { stubCheckout } = await setTier(tierId);
      if (stubCheckout) {
        setNote(
          `${tierId === "vip" ? "VIP" : "Insider"} switch saved on your profile. Stripe checkout is stubbed — add price IDs from .env.example before charging. Discord role updates when payment connects. Support: ${STUDIO_EMAIL}.`,
        );
      } else {
        setNote("Switched to Free. Paid Discord roles drop when the billed period ends (stubbed).");
      }
      router.push("/account");
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Could not update membership.");
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">Memberships</p>
      <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground">Members</h1>
      <p className="mt-2 max-w-2xl text-sm text-secondary">
        Three seats: Free for Your studio tracking, Insider for monthly perks + Discord, VIP for full vault, priority
        reactions, and mix discount.
      </p>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        {MEMBER_TIERS.map((tier) => {
          const label = tierActionLabel(user?.tier, tier.id);
          const isCurrent = user?.tier === tier.id;
          return (
            <article
              key={tier.id}
              className={cx(
                "flex flex-col border border-line bg-panel",
                tier.best && "border-t-2 border-t-gold",
                isCurrent && "ring-1 ring-gold/40",
              )}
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
              <ul className="flex-1 space-y-2 px-5 py-4 text-sm text-secondary">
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
                  disabled={isCurrent}
                  className={cx(tier.best || !isCurrent ? primaryButton : ghostButton, "w-full disabled:opacity-60")}
                  onClick={() => onSelect(tier.id)}
                >
                  {label}
                </button>
                <p className="mt-2 text-center text-[11px] text-muted">Discord role: {tier.discordRole}</p>
              </div>
            </article>
          );
        })}
      </div>

      {note ? <p className="mt-4 border border-line bg-panel px-4 py-3 text-sm leading-6 text-secondary">{note}</p> : null}

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/members/vault" className={ghostButton}>
          Preview the member vault
        </Link>
        <Link href="/account" className={ghostButton}>
          Profile & Settings
        </Link>
      </div>
    </div>
  );
}
