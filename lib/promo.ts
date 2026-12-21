import type { SaleCategoryId } from "@/lib/site-cms";

export type PromoDiscountType = "percent" | "custom";

/** Empty / ["all"] = every product category. Otherwise category ids. */
export type PromoAppliesTo = Array<"all" | SaleCategoryId>;

export type AppliedPromo = {
  code: string;
  promotionCodeId: string;
  percentOff: number | null;
  amountOff: number | null;
  /** Absolute unit price when discountType === "custom" ($0 = Free). */
  customPrice?: number | null;
  discountType?: PromoDiscountType;
  appliesTo?: PromoAppliesTo;
  label: string;
};

export function normalizePromoCode(code: string) {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

export function roundPromoMoney(value: number) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function promoAppliesToCategory(
  appliesTo: PromoAppliesTo | null | undefined,
  category: SaleCategoryId | string,
): boolean {
  const list = appliesTo?.length ? appliesTo : (["all"] as PromoAppliesTo);
  if (list.includes("all")) return true;
  return list.includes(category as SaleCategoryId);
}

/** Per-unit price after a studio / applied promo. */
export function applyPromoToUnitPrice(unitPrice: number, promo: AppliedPromo | null) {
  const regular = roundPromoMoney(unitPrice);
  if (!promo || regular < 0) return Math.max(0, regular);

  if (promo.discountType === "custom" && promo.customPrice != null && Number.isFinite(promo.customPrice)) {
    return roundPromoMoney(Math.max(0, promo.customPrice));
  }

  if (promo.percentOff != null && promo.percentOff > 0) {
    const pct = Math.min(100, Math.max(0, promo.percentOff));
    return roundPromoMoney(regular * (1 - pct / 100));
  }

  if (promo.amountOff != null && promo.amountOff > 0) {
    return roundPromoMoney(Math.max(0, regular - promo.amountOff));
  }

  return regular;
}

export function discountFromPromo(
  subtotal: number,
  promo: AppliedPromo | null,
  options?: { itemCount?: number },
) {
  if (!promo || subtotal <= 0) return 0;

  if (promo.discountType === "custom" && promo.customPrice != null && Number.isFinite(promo.customPrice)) {
    const count = Math.max(1, options?.itemCount ?? 1);
    const target = roundPromoMoney(Math.max(0, promo.customPrice) * count);
    return Math.min(subtotal, Math.max(0, roundPromoMoney(subtotal - target)));
  }

  if (promo.percentOff != null && promo.percentOff > 0) {
    return Math.min(subtotal, roundPromoMoney((subtotal * promo.percentOff) / 100));
  }
  if (promo.amountOff != null && promo.amountOff > 0) {
    return Math.min(subtotal, promo.amountOff);
  }
  return 0;
}

export function formatPromoLabel(promo: AppliedPromo) {
  if (promo.discountType === "custom" && promo.customPrice != null) {
    if (promo.customPrice <= 0) return "Free";
    return `$${promo.customPrice.toFixed(2)} each`;
  }
  if (promo.percentOff != null) return `${promo.percentOff}% off`;
  if (promo.amountOff != null) {
    return `$${promo.amountOff.toFixed(2)} off`;
  }
  return promo.label || promo.code;
}
