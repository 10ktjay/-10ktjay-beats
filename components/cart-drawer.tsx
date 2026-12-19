"use client";

import { useState } from "react";
import Link from "next/link";
import { licenseById } from "@/lib/catalog";
import { discountFromPromo } from "@/lib/promo";
import { cx, money } from "@/lib/format";
import { CoverArt } from "@/components/cover-art";
import { PromoCodeField } from "@/components/promo-code-field";
import { useAuth } from "@/components/auth-provider";
import { useStudio } from "@/components/studio-provider";
import { ghostButton, primaryButton } from "@/components/ui";

export function CartDrawer() {
  const { items, cartOpen, setCartOpen, removeFromCart, mastering, setMastering, promo } = useStudio();
  const { user } = useAuth();
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState("");
  const [legalName, setLegalName] = useState(user?.displayName ?? "");
  const [dob, setDob] = useState("");
  const beatTotal = items.reduce((sum, item) => sum + item.price, 0);
  const upsell = mastering && items.length > 0 ? 5 : 0;
  const subtotal = beatTotal + upsell;
  const discount = discountFromPromo(subtotal, promo);
  const total = Math.max(0, subtotal - discount);

  async function onCheckout() {
    if (items.length === 0 || pending) return;
    if (legalName.trim().length < 2) {
      setNote("Add your full legal name for the license / split sheet.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      setNote("Add your date of birth (required for licensing records).");
      return;
    }
    setPending(true);
    setNote("");
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((item) => ({
            beatId: item.beatId,
            title: item.title,
            license: item.license,
            price: item.price,
          })),
          mastering,
          masteringAddon: mastering,
          email: user?.email ?? "",
          legalName: legalName.trim(),
          dob,
          promoCode: promo?.code ?? "",
          promotionCodeId: promo?.promotionCodeId ?? "",
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        url?: string;
        stubbed?: boolean;
        error?: string;
        message?: string;
      } | null;
      if (!response.ok || !data?.ok || !data.url) {
        setNote(data?.error ?? "Checkout failed. Try again.");
        console.error("[cart checkout]", data?.error ?? response.status);
        return;
      }
      if (data.stubbed) {
        setNote(data.message ?? "Stripe stubbed — redirecting to Your studio orders.");
      }
      window.location.href = data.url;
    } catch {
      setNote("Could not reach checkout. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={cx("fixed inset-0 z-50", cartOpen ? "" : "pointer-events-none")} aria-hidden={!cartOpen}>
      <button
        type="button"
        tabIndex={cartOpen ? 0 : -1}
        className={cx("absolute inset-0 bg-black/60 transition duration-200", cartOpen ? "opacity-100" : "opacity-0")}
        aria-label="Close cart"
        onClick={() => setCartOpen(false)}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        inert={cartOpen ? undefined : true}
        className={cx(
          "absolute top-0 right-0 flex h-full max-h-[100dvh] w-full max-w-md flex-col border-l border-white/15 bg-[#0d0d11]/88 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl transition duration-200",
          cartOpen ? "translate-x-0" : "translate-x-full",
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
          <h2 id="cart-title" className="font-display text-lg font-semibold text-foreground">
            Cart
          </h2>
          <button type="button" onClick={() => setCartOpen(false)} className="text-sm text-secondary hover:text-foreground">
            Close
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {items.length === 0 ? (
            <div className="border border-line bg-background p-4 text-sm leading-6 text-muted">
              <p>Your cart is empty.</p>
              <p className="mt-2">Pick a lease from the beat store, or book a session if the record needs a mix.</p>
            </div>
          ) : (
            items.map((item) => {
              const license = licenseById(item.license);
              return (
                <article key={item.beatId} className="flex gap-3 border border-line bg-background p-3">
                  <CoverArt title={item.title} gradient={item.gradient} className="h-12 w-12 shrink-0 rounded-md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-foreground">{item.title}</p>
                    <p className="text-xs text-muted">
                      {license.name} · {license.detail}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-gold">{money(item.price)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (items.length === 1) setMastering(false);
                      removeFromCart(item.beatId);
                    }}
                    className="self-start text-xs text-muted transition hover:text-studio"
                  >
                    Remove
                  </button>
                </article>
              );
            })
          )}

          <label
            className={cx(
              "flex items-start gap-3 border p-3 text-sm",
              items.length === 0 ? "border-line opacity-50" : "border-line bg-background",
            )}
          >
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-gold"
              checked={mastering && items.length > 0}
              disabled={items.length === 0}
              onChange={(event) => setMastering(event.target.checked)}
            />
            <span>
              <span className="font-semibold text-foreground">Instant AI Mastering</span>
              <span className="text-gold"> · $5.00</span>
              <span className="mt-1 block text-xs leading-5 text-muted">
                Optional loudness pass on the leased files. Not a replacement for a studio mix.
              </span>
            </span>
          </label>

          <PromoCodeField subtotal={subtotal} />

          <div className="space-y-2 rounded-xl border border-white/12 bg-black/30 p-3">
            <p className="text-[11px] font-semibold tracking-wide text-secondary uppercase">Licensee (private)</p>
            <input
              value={legalName}
              onChange={(event) => setLegalName(event.target.value)}
              placeholder="Full legal name"
              aria-label="Full legal name"
              className="h-10 w-full rounded-lg border border-white/12 bg-[#0f0f13] px-3 text-sm text-white outline-none focus:border-[#C81D48]"
              autoComplete="name"
            />
            <input
              type="date"
              value={dob}
              onChange={(event) => setDob(event.target.value)}
              aria-label="Date of birth"
              className="h-10 w-full rounded-lg border border-white/12 bg-[#0f0f13] px-3 text-sm text-white outline-none focus:border-[#C81D48]"
            />
            <p className="text-[11px] leading-4 text-muted">
              Used only on owner license records — never shown on public pages.
            </p>
          </div>

          <Link href="/book" onClick={() => setCartOpen(false)} className={cx(ghostButton, "w-full")}>
            Need a mix or clips? Book Me
          </Link>
        </div>

        <div className="space-y-3 border-t border-line px-4 py-4">
          <div className="flex items-center justify-between text-sm text-secondary">
            <span>Leases</span>
            <span>{money(beatTotal)}</span>
          </div>
          <div className="flex items-center justify-between text-sm text-secondary">
            <span>AI mastering</span>
            <span>{money(upsell)}</span>
          </div>
          {discount > 0 ? (
            <div className="flex items-center justify-between text-sm text-gold">
              <span>Promo ({promo?.code})</span>
              <span>−{money(discount)}</span>
            </div>
          ) : null}
          <div className="flex items-center justify-between text-base font-semibold text-foreground">
            <span>Total</span>
            <span className="text-gold">{money(total)}</span>
          </div>
          {note ? (
            <p className="border border-line bg-background px-3 py-2 text-sm leading-6 text-secondary">{note}</p>
          ) : null}
          <button
            type="button"
            className={cx(primaryButton, "w-full")}
            disabled={items.length === 0 || pending}
            onClick={() => void onCheckout()}
          >
            {pending ? "Starting checkout…" : `Checkout · ${money(total)}`}
          </button>
        </div>
      </aside>
    </div>
  );
}
