"use client";

import { useState } from "react";
import Link from "next/link";
import { licenseById } from "@/lib/catalog";
import { cx, money } from "@/lib/format";
import { CoverArt } from "@/components/cover-art";
import { useStudio } from "@/components/studio-provider";
import { ghostButton, primaryButton } from "@/components/ui";

export function CartDrawer() {
  const { items, cartOpen, setCartOpen, removeFromCart, mastering, setMastering } = useStudio();
  const [receiptFor, setReceiptFor] = useState<string | null>(null);
  const beatTotal = items.reduce((sum, item) => sum + item.price, 0);
  const upsell = mastering && items.length > 0 ? 5 : 0;
  const total = beatTotal + upsell;
  const signature = `${items.map((item) => `${item.beatId}:${item.license}`).join("|")}:${mastering}`;
  const receipt = receiptFor === signature;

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
          "absolute top-0 right-0 flex h-full w-full max-w-md flex-col border-l border-line bg-panel transition duration-200",
          cartOpen ? "translate-x-0" : "translate-x-full",
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-line px-4">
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

          <Link href="/services" onClick={() => setCartOpen(false)} className={cx(ghostButton, "w-full")}>
            Need a real mix? Book Mixing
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
          <div className="flex items-center justify-between text-base font-semibold text-foreground">
            <span>Total</span>
            <span className="text-gold">{money(total)}</span>
          </div>
          {receipt ? (
            <p className="border border-line bg-background px-3 py-2 text-sm leading-6 text-secondary">
              No card was charged. This local build keeps the cart in the browser until Stripe keys from .env.example
              are connected.
            </p>
          ) : null}
          <button
            type="button"
            className={cx(primaryButton, "w-full")}
            disabled={items.length === 0}
            onClick={() => setReceiptFor(signature)}
          >
            Checkout · {money(total)}
          </button>
        </div>
      </aside>
    </div>
  );
}
