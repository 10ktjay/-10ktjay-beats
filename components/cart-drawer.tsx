"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import Link from "next/link";
import { licenseById } from "@/lib/catalog";
import { multiBeatDiscountDollars, sheetFromSettings } from "@/lib/pricing";
import { discountFromPromo } from "@/lib/promo";
import { cx, money } from "@/lib/format";
import { CoverArt } from "@/components/cover-art";
import { Portal } from "@/components/portal";
import { PromoCodeField } from "@/components/promo-code-field";
import { useAuth } from "@/components/auth-provider";
import { useStudio } from "@/components/studio-provider";
import { InstantAiMaster } from "@/components/instant-ai-master";
import { TipJarButton } from "@/components/tip-jar";
import { Field, ghostButton, inputClass, primaryButton } from "@/components/ui";
import { drawerSpring, fadeTransition } from "@/lib/motion";

export function CartDrawer() {
  const { items, cartOpen, setCartOpen, removeFromCart, mastering, setMastering, masterJobId, setMasterJobId, promo, siteSettings } = useStudio();
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState("");
  const [licenseStepOpen, setLicenseStepOpen] = useState(false);
  const [legalName, setLegalName] = useState("");
  const [dob, setDob] = useState("");
  const hasItems = items.length > 0;
  const sheet = sheetFromSettings(siteSettings);
  const beatTotal = items.reduce((sum, item) => sum + item.price, 0);
  const multiBeatOff = multiBeatDiscountDollars(beatTotal, items.length, sheet.multiBeatDiscountPct);
  const upsell = mastering && hasItems ? sheet.mastering : 0;
  const beatSubtotal = Math.max(0, beatTotal - multiBeatOff);
  const subtotal = beatSubtotal + upsell;
  const discount = discountFromPromo(beatSubtotal, promo, { itemCount: Math.max(1, items.length) });
  const total = Math.max(0, beatSubtotal - discount) + upsell;

  useEffect(() => {
    if (!cartOpen) {
      setLicenseStepOpen(false);
      setNote("");
    }
  }, [cartOpen]);

  useEffect(() => {
    if (!hasItems) {
      setLicenseStepOpen(false);
      setMastering(false);
      setMasterJobId("");
    }
  }, [hasItems, setMastering, setMasterJobId]);

  useEffect(() => {
    if (licenseStepOpen && !legalName && user?.displayName) {
      setLegalName(user.displayName);
    }
  }, [licenseStepOpen, legalName, user?.displayName]);

  function openLicenseStep() {
    if (!hasItems || pending) return;
    setNote("");
    setLicenseStepOpen(true);
  }

  async function onConfirmCheckout() {
    if (!hasItems || pending) return;
    if (legalName.trim().length < 2) {
      setNote("Add your full legal name for the license / split sheet.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      setNote("Add your date of birth (required for licensing records).");
      return;
    }
    if (mastering && !masterJobId) {
      setNote("Upload the mix for Instant AI Master before checkout.");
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
          masterJobId: mastering ? masterJobId : "",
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
        free?: boolean;
        error?: string;
        message?: string;
      } | null;
      if (!response.ok || !data?.ok || !data.url) {
        setNote(data?.error ?? "Checkout failed. Try again.");
        console.error("[cart checkout]", data?.error ?? response.status);
        return;
      }
      if (data.free) {
        setNote(data.message ?? "Free order completed — redirecting to Your studio orders.");
      } else if (data.stubbed) {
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
    <Portal>
      <AnimatePresence>
        {cartOpen ? (
          <div key="cart-root" className="fixed inset-0 z-50">
            <motion.button
              type="button"
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reduce ? undefined : { opacity: 0 }}
              transition={fadeTransition}
              tabIndex={0}
              className="absolute inset-0 bg-black/60"
              aria-label="Close cart"
              onClick={() => setCartOpen(false)}
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-labelledby="cart-title"
              initial={reduce ? false : { x: "100%" }}
              animate={{ x: 0 }}
              exit={reduce ? undefined : { x: "100%" }}
              transition={reduce ? { duration: 0 } : drawerSpring}
              className="panel-modal absolute top-0 right-0 flex h-full max-h-[100dvh] w-full max-w-md flex-col border-l shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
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
          {!hasItems ? (
            <div className="border border-line bg-background p-4 text-sm leading-6 text-muted">
              <p>Your cart is empty.</p>
              <p className="mt-2">Pick a lease from the beat store, or book a session if the record needs a mix.</p>
            </div>
          ) : (
            <>
              {items.map((item) => {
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
              })}

              <label className="flex items-start gap-3 border border-line bg-background p-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-gold"
                  checked={mastering}
                  onChange={(event) => {
                    setMastering(event.target.checked);
                    if (!event.target.checked) setMasterJobId("");
                  }}
                />
                <span>
                  <span className="font-semibold text-foreground">Instant AI Master</span>
                  <span className="text-gold"> · {money(sheet.mastering)}</span>
                  <span className="mt-1 block text-xs leading-5 text-muted">
                    Quick loudness pass when you cannot wait on a studio turnaround. Complements human studio services. Upload your mix below — not a replacement for Book Me.
                  </span>
                </span>
              </label>
              {mastering ? (
                <InstantAiMaster compact addonPriceUsd={sheet.mastering} onJobReady={setMasterJobId} />
              ) : null}

              <PromoCodeField
                subtotal={beatSubtotal}
                itemCount={Math.max(1, items.length)}
                categories={["beats"]}
              />
            </>
          )}

          <Link href="/book" onClick={() => setCartOpen(false)} className={cx(ghostButton, "w-full")}>
            Need a mix or clips? Book Me
          </Link>
          <TipJarButton
            source="cart"
            className={cx(ghostButton, "w-full border-[#E11D2E]/35 text-[#E11D2E]")}
            label="Optional tip"
            onOpen={() => setCartOpen(false)}
          />
        </div>

        <div className="space-y-3 border-t border-line px-4 py-4">
          {hasItems ? (
            <>
              <div className="flex items-center justify-between text-sm text-secondary">
                <span>Leases</span>
                <span>{money(beatTotal)}</span>
              </div>
              {upsell > 0 ? (
                <div className="flex items-center justify-between text-sm text-secondary">
                  <span>AI mastering</span>
                  <span>{money(upsell)}</span>
                </div>
              ) : null}
              {multiBeatOff > 0 ? (
                <div className="flex items-center justify-between text-sm text-gold">
                  <span>Multi-beat ({sheet.multiBeatDiscountPct}%)</span>
                  <span>−{money(multiBeatOff)}</span>
                </div>
              ) : null}
              {discount > 0 ? (
                <div className="flex items-center justify-between text-sm text-gold">
                  <span>Promo ({promo?.code})</span>
                  <span>−{money(discount)}</span>
                </div>
              ) : null}
            </>
          ) : null}
          <div className="flex items-center justify-between text-base font-semibold text-foreground">
            <span>Total</span>
            <span className="text-gold">{money(total)}</span>
          </div>
          {note && !licenseStepOpen ? (
            <p className="border border-line bg-background px-3 py-2 text-sm leading-6 text-secondary">{note}</p>
          ) : null}
          <button
            type="button"
            className={cx(primaryButton, "w-full")}
            disabled={!hasItems || pending}
            onClick={openLicenseStep}
          >
            {pending ? "Starting checkout…" : hasItems ? `Checkout · ${money(total)}` : "Checkout"}
          </button>
        </div>

              {/* Licensee step — only during checkout, never while browsing / empty cart */}
              {licenseStepOpen && hasItems ? (
                <div className="absolute inset-0 z-10 flex items-end justify-center bg-black/70 p-4 sm:items-center">
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="licensee-title"
                    className="panel-modal w-full max-w-md rounded-2xl p-5 shadow-2xl"
                  >
                    <p className="text-[11px] font-semibold tracking-[0.18em] text-gold uppercase">Checkout</p>
                    <h3 id="licensee-title" className="mt-1 font-display text-xl font-semibold text-foreground">
                      Licensee details
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-secondary">
                      Full legal name and date of birth are saved privately on the owner license record and your invoice
                      email — never shown on public pages.
                    </p>

                    <div className="mt-4 space-y-3">
                      <Field label="Full legal name" htmlFor="checkout-legal-name">
                        <input
                          id="checkout-legal-name"
                          value={legalName}
                          onChange={(event) => setLegalName(event.target.value)}
                          placeholder="Full legal name"
                          className={inputClass}
                          autoComplete="name"
                          autoFocus
                        />
                      </Field>
                      <Field label="Date of birth" htmlFor="checkout-dob">
                        <input
                          id="checkout-dob"
                          type="date"
                          value={dob}
                          onChange={(event) => setDob(event.target.value)}
                          className={inputClass}
                        />
                      </Field>
                    </div>

                    {note ? (
                      <p className="mt-3 border border-[#C81D48]/40 bg-black/40 px-3 py-2 text-sm text-secondary">{note}</p>
                    ) : null}

                    <div className="mt-5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={cx(primaryButton, "flex-1")}
                        disabled={pending}
                        onClick={() => void onConfirmCheckout()}
                      >
                        {pending ? "Starting checkout…" : `Continue to payment · ${money(total)}`}
                      </button>
                      <button
                        type="button"
                        className={cx(ghostButton, "flex-1")}
                        disabled={pending}
                        onClick={() => {
                          setLicenseStepOpen(false);
                          setNote("");
                        }}
                      >
                        Back to cart
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </Portal>
  );
}
