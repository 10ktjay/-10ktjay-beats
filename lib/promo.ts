export type AppliedPromo = {
  code: string;
  promotionCodeId: string;
  percentOff: number | null;
  amountOff: number | null;
  label: string;
};

export function normalizePromoCode(code: string) {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

export function discountFromPromo(subtotal: number, promo: AppliedPromo | null) {
  if (!promo || subtotal <= 0) return 0;
  if (promo.percentOff != null && promo.percentOff > 0) {
    return Math.min(subtotal, Math.round((subtotal * promo.percentOff) / 100 * 100) / 100);
  }
  if (promo.amountOff != null && promo.amountOff > 0) {
    return Math.min(subtotal, promo.amountOff);
  }
  return 0;
}

export function formatPromoLabel(promo: AppliedPromo) {
  if (promo.percentOff != null) return `${promo.percentOff}% off`;
  if (promo.amountOff != null) {
    return `$${promo.amountOff.toFixed(2)} off`;
  }
  return promo.label || promo.code;
}

/** Local stub when Stripe is not configured — for previewing cart math. */
export function stubPromoLookup(code: string): AppliedPromo | null {
  const normalized = normalizePromoCode(code);
  if (normalized === "SAVE20" || normalized === "LEASE20" || normalized === "20OFF") {
    return {
      code: normalized,
      promotionCodeId: `stub_${normalized}`,
      percentOff: 20,
      amountOff: null,
      label: "20% off",
    };
  }
  return null;
}
