"use client";

import { useState, type FormEvent } from "react";
import { discountFromPromo, formatPromoLabel, type AppliedPromo } from "@/lib/promo";
import { money } from "@/lib/format";
import { inputClass, primaryButton } from "@/components/ui";
import { useStudio } from "@/components/studio-provider";

export function PromoCodeField({
  subtotal,
  itemCount = 1,
  categories = ["beats"],
}: {
  subtotal: number;
  itemCount?: number;
  categories?: string[];
}) {
  const { promo, setPromo, clearPromo } = useStudio();
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const savings = discountFromPromo(subtotal, promo, { itemCount });

  async function onApply(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!draft.trim()) {
      setError("Enter a promo code.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: draft, categories }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        promo?: AppliedPromo;
      } | null;
      if (!response.ok || !data?.ok || !data.promo) {
        setError(data?.error ?? "Could not apply that code.");
        return;
      }
      setPromo(data.promo);
      setDraft("");
    } catch {
      setError("Could not reach promo validation. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (promo) {
    return (
      <div className="border border-gold/40 bg-canvas px-3 py-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wide text-gold uppercase">Promo applied</p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {promo.code} · {formatPromoLabel(promo)}
            </p>
            {savings > 0 ? (
              <p className="mt-1 text-xs text-secondary">
                {savings >= subtotal - 0.001
                  ? "Free on this cart"
                  : `Saving ${money(savings)} on this cart`}
              </p>
            ) : promo?.discountType === "custom" && (promo.customPrice ?? 0) <= 0 ? (
              <p className="mt-1 text-xs text-secondary">Free on this cart</p>
            ) : null}
          </div>
          <button
            type="button"
            className="grid h-8 w-8 place-items-center rounded-full border border-line text-secondary transition hover:text-studio"
            aria-label="Remove promo code"
            onClick={clearPromo}
          >
            ×
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void onApply(event)} className="space-y-2 border border-line bg-canvas p-3">
      <label htmlFor="promo-code" className="block text-xs font-semibold tracking-wide text-secondary uppercase">
        Promo code
      </label>
      <div className="flex gap-2">
        <input
          id="promo-code"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Enter code"
          autoComplete="off"
          className={inputClass}
        />
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? "…" : "Apply"}
        </button>
      </div>
      {error ? <p className="text-xs text-studio">{error}</p> : null}
      <p className="text-[11px] leading-5 text-muted">Join the newsletter for a promo code.</p>
    </form>
  );
}
