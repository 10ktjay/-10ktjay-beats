import type { LicenseId } from "@/lib/types";
import {
  DEFAULT_SITE_SETTINGS,
  type MasterSaleSettings,
  type SaleCategoryId,
  type SiteSettings,
} from "@/lib/site-cms";

export type LicensePriceSheet = {
  basic: number;
  premium: number;
  exclusive: number;
  mastering: number;
  multiBeatDiscountPct: number;
};

export type PricedAmount = {
  /** Pre-sale unit price */
  regular: number;
  /** Amount charged / shown as current */
  amount: number;
  onSale: boolean;
  label: string;
};

export type BeatPriceFields = {
  id: string;
  priceBasic?: number | null;
  pricePremium?: number | null;
  priceExclusive?: number | null;
  /** Optional per-item sale override (absolute dollars). When > 0 and sale active for item, wins over % / fixed mode. */
  salePrice?: number | null;
};

export function roundMoney(value: number) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function sheetFromSettings(settings: SiteSettings | null | undefined): LicensePriceSheet {
  const s = settings ?? DEFAULT_SITE_SETTINGS;
  return {
    basic: roundMoney(Number(s.license_basic) || DEFAULT_SITE_SETTINGS.license_basic),
    premium: roundMoney(Number(s.license_premium) || DEFAULT_SITE_SETTINGS.license_premium),
    exclusive: roundMoney(Number(s.license_exclusive) || DEFAULT_SITE_SETTINGS.license_exclusive),
    mastering: roundMoney(Number(s.mastering_addon) || DEFAULT_SITE_SETTINGS.mastering_addon),
    multiBeatDiscountPct: Math.max(0, Number(s.multi_beat_discount_pct) || 0),
  };
}

export function isSaleActive(sale: MasterSaleSettings | null | undefined, now = Date.now()): boolean {
  if (!sale?.enabled) return false;
  const expires = (sale.expires_at || "").trim();
  if (!expires) return true;
  const ts = Date.parse(expires);
  if (!Number.isFinite(ts)) return true;
  return ts > now;
}

export function itemOnSale(
  sale: MasterSaleSettings | null | undefined,
  category: SaleCategoryId,
  itemId: string,
  now = Date.now(),
): boolean {
  if (!isSaleActive(sale, now) || !itemId) return false;
  const list = sale?.selected?.[category];
  return Array.isArray(list) && list.includes(itemId);
}

/**
 * True when salePriceOverride was explicitly provided (including 0 = Free).
 * null / undefined / NaN = unset (fall through to Master Sale formula).
 */
export function hasSalePriceOverride(value: number | null | undefined): value is number {
  return value != null && Number.isFinite(Number(value));
}

/** Apply master sale (or per-item sale_price override, including $0 Free) to a regular unit price. */
export function applySalePrice(
  regularInput: number,
  sale: MasterSaleSettings | null | undefined,
  category: SaleCategoryId,
  itemId: string,
  options?: { salePriceOverride?: number | null; now?: number },
): PricedAmount {
  const regular = roundMoney(regularInput);
  const empty: PricedAmount = { regular, amount: regular, onSale: false, label: "" };
  if (regular <= 0) return empty;

  const label = (sale?.label || "SALE").trim() || "SALE";

  // Explicit per-item override (incl. $0 Free) always wins when set — no Master Sale tick required.
  if (hasSalePriceOverride(options?.salePriceOverride)) {
    const amount = roundMoney(Math.max(0, Number(options.salePriceOverride)));
    if (!(amount < regular)) return empty;
    return { regular, amount, onSale: true, label };
  }

  if (!itemOnSale(sale, category, itemId, options?.now)) return empty;

  let amount = regular;
  if (sale?.mode === "fixed") {
    amount = roundMoney(Math.max(0, Number(sale.fixed_price) || 0));
  } else {
    const pct = Math.min(100, Math.max(0, Number(sale?.percent_off) || 0));
    amount = roundMoney(regular * (1 - pct / 100));
  }

  if (!(amount < regular)) return empty;
  return { regular, amount: Math.max(0, amount), onSale: true, label };
}

export function resolveBeatTierRegular(
  beat: BeatPriceFields | null | undefined,
  license: LicenseId,
  sheet: LicensePriceSheet,
): number {
  const override =
    license === "basic"
      ? beat?.priceBasic
      : license === "premium"
        ? beat?.pricePremium
        : beat?.priceExclusive;
  const n = Number(override);
  if (Number.isFinite(n) && n > 0) return roundMoney(n);
  return license === "basic" ? sheet.basic : license === "premium" ? sheet.premium : sheet.exclusive;
}

export function resolveBeatTierPrice(
  beat: BeatPriceFields | null | undefined,
  license: LicenseId,
  settings: SiteSettings | null | undefined,
  now = Date.now(),
): PricedAmount {
  const sheet = sheetFromSettings(settings);
  const regular = resolveBeatTierRegular(beat, license, sheet);
  return applySalePrice(regular, settings?.master_sale, "beats", beat?.id ?? "", {
    salePriceOverride: beat?.salePrice,
    now,
  });
}

export function resolvePackagePrice(
  pkg: { id: string; price: number; salePrice?: number | null },
  settings: SiteSettings | null | undefined,
  now = Date.now(),
): PricedAmount {
  return applySalePrice(Number(pkg.price) || 0, settings?.master_sale, "packages", pkg.id, {
    salePriceOverride: pkg.salePrice,
    now,
  });
}

export function resolveCatalogItemPrice(
  item: { id: string; price?: number | null; salePrice?: number | null },
  category: Exclude<SaleCategoryId, "packages" | "beats">,
  settings: SiteSettings | null | undefined,
  fallback = 0,
  now = Date.now(),
): PricedAmount {
  const regular = roundMoney(Number(item.price) > 0 ? Number(item.price) : fallback);
  return applySalePrice(regular, settings?.master_sale, category, item.id, {
    salePriceOverride: item.salePrice,
    now,
  });
}

/** Cart-level multi-beat discount dollars (after per-line sale prices). */
export function multiBeatDiscountDollars(beatLineTotal: number, beatCount: number, pct: number) {
  if (beatCount < 2 || pct <= 0 || beatLineTotal <= 0) return 0;
  return roundMoney(beatLineTotal * (Math.min(100, Math.max(0, pct)) / 100));
}

export function metaPrice(meta: Record<string, unknown> | null | undefined, key: string): number | null {
  const n = Number(meta?.[key]);
  return Number.isFinite(n) && n > 0 ? roundMoney(n) : null;
}
