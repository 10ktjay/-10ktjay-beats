"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MEMBER_TIERS } from "@/lib/catalog";
import { tierActionLabel, type AccountTierId } from "@/lib/account-data";
import { STUDIO_EMAIL } from "@/lib/brand";
import { cx, money } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { ghostButton, primaryButton, PopularBadge } from "@/components/ui";

export function MembersView() {
  const router = useRouter();
  const { user, openAuth, setTier } = useAuth();
  const [note, setNote] = useState("");
  const [pendingTier, setPendingTier] = useState<AccountTierId | null>(null);

  async function startMembershipCheckout(tierId: "insider" | "vip") {
    const response = await fetch("/api/checkout/membership", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier: tierId }),
    });
    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      url?: string;
      stubbed?: boolean;
      error?: string;
      message?: string;
    } | null;
    if (!response.ok || !data?.ok || !data.url) {
      throw new Error(data?.error ?? "Membership checkout failed.");
    }
    if (data.stubbed) {
      await setTier(tierId);
      setNote(data.message ?? "Stripe stubbed — membership saved locally.");
    }
    window.location.href = data.url;
  }

  async function onSelect(tierId: AccountTierId) {
    if (!user) {
      openAuth("signup", tierId);
      return;
    }
    if (user.tier === tierId) {
      setNote(`${tierId === "vip" ? "VIP" : tierId === "insider" ? "Insider" : "Free"} is already your current plan.`);
      return;
    }

    setPendingTier(tierId);
    setNote("");
    try {
      if (tierId === "insider" || tierId === "vip") {
        await startMembershipCheckout(tierId);
        return;
      }

      await setTier("free");
      setNote("Switched to Free. Paid Discord roles drop when the billed period ends.");
      router.push("/account");
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Could not update membership.");
    } finally {
      setPendingTier(null);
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
          const busy = pendingTier === tier.id;
          return (
            <article
              key={tier.id}
              className={cx(
                "flex flex-col rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1 backdrop-blur-xl",
                tier.best && "border-[#C81D48] shadow-[0_0_28px_rgba(158,16,50,0.25)]",
                isCurrent && "ring-1 ring-[#C81D48]/40",
              )}
            >
              <div className="border-b border-white/10 px-5 py-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-2xl font-semibold text-white">{tier.name}</h2>
                  {tier.best ? <PopularBadge /> : null}
                </div>
                <p className="mt-3 font-display text-3xl text-white">
                  {money(tier.price)}
                  <span className="text-base font-sans font-medium text-muted">/mo</span>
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
                <button
                  type="button"
                  disabled={isCurrent || pendingTier !== null}
                  className={cx(tier.best || !isCurrent ? primaryButton : ghostButton, "w-full disabled:opacity-60")}
                  onClick={() => void onSelect(tier.id)}
                >
                  {busy ? "Starting Stripe…" : label}
                </button>
                <p className="mt-2 text-center text-[11px] text-muted">Discord role: {tier.discordRole}</p>
              </div>
            </article>
          );
        })}
      </div>

      {note ? <p className="mt-4 border border-line bg-panel px-4 py-3 text-sm leading-6 text-secondary">{note}</p> : null}
      <p className="mt-3 text-xs text-muted">
        Paid plans open Stripe Checkout. Support:{" "}
        <a className="text-gold hover:underline" href={`mailto:${STUDIO_EMAIL}`}>
          {STUDIO_EMAIL}
        </a>
        .
      </p>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/vault" className={ghostButton}>
          Preview the member vault
        </Link>
        {user ? (
          <Link href="/account" className={ghostButton}>
            Profile &amp; Settings
          </Link>
        ) : (
          <button type="button" className={ghostButton} onClick={() => openAuth("signin")}>
            Sign in for profile
          </button>
        )}
      </div>
    </div>
  );
}
