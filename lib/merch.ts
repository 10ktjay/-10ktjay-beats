export const DEFAULT_MERCH_SIZES = ["S", "M", "L", "XL"] as const;

export const MERCH_SELECT =
  "id,title,description,price_cents,sale_price_cents,on_sale,image_url,sizes,active,sort_order,created_at,updated_at";

export type MerchItem = {
  id: string;
  title: string;
  description: string | null;
  price_cents: number;
  sale_price_cents: number | null;
  on_sale: boolean;
  /** Regular price in dollars, derived from price_cents. */
  price: number;
  image_url: string | null;
  sizes: string[];
  active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
};

function asCents(value: unknown, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.round(n));
}

function asSizes(value: unknown): string[] {
  if (!Array.isArray(value)) return [...DEFAULT_MERCH_SIZES];
  const sizes = value
    .map((entry) => String(entry ?? "").trim())
    .filter(Boolean);
  return sizes.length > 0 ? sizes : [...DEFAULT_MERCH_SIZES];
}

export function mapMerchRow(row: Record<string, unknown>): MerchItem {
  const legacyPrice = Number(row.price ?? 0);
  const priceCents =
    row.price_cents != null
      ? asCents(row.price_cents)
      : Number.isFinite(legacyPrice)
        ? Math.max(0, Math.round(legacyPrice * 100))
        : 0;
  const saleRaw = row.sale_price_cents;
  const saleCents =
    saleRaw == null || saleRaw === ""
      ? null
      : asCents(saleRaw, 0);

  return {
    id: String(row.id),
    title: String(row.title ?? "").trim() || "Merch item",
    description:
      typeof row.description === "string" && row.description.trim() ? row.description.trim() : null,
    price_cents: priceCents,
    sale_price_cents: saleCents,
    on_sale: row.on_sale === true,
    price: priceCents / 100,
    image_url: typeof row.image_url === "string" && row.image_url.trim() ? row.image_url.trim() : null,
    sizes: asSizes(row.sizes),
    active: row.active !== false,
    sort_order: Number.isFinite(Number(row.sort_order)) ? Math.round(Number(row.sort_order)) : 0,
    created_at: typeof row.created_at === "string" ? row.created_at : undefined,
    updated_at: typeof row.updated_at === "string" ? row.updated_at : undefined,
  };
}

export function merchSaleActive(item: Pick<MerchItem, "on_sale" | "sale_price_cents" | "price_cents">) {
  return (
    item.on_sale === true &&
    item.sale_price_cents != null &&
    item.sale_price_cents < item.price_cents
  );
}

export function parseMerchSizes(value: unknown): string[] | null {
  if (value == null) return [...DEFAULT_MERCH_SIZES];
  const raw = Array.isArray(value)
    ? value
    : String(value)
        .split(",")
        .map((part) => part.trim());
  const sizes = raw.map((entry) => String(entry ?? "").trim()).filter(Boolean);
  if (sizes.length === 0) return [...DEFAULT_MERCH_SIZES];
  if (sizes.some((size) => size.length > 12)) return null;
  return sizes;
}

export function dollarsToCents(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export function isBasicBeatLeaseLine(line: string) {
  return /beat\s*lease/i.test(line) && /basic/i.test(line);
}

/** Storefront copy for the Complete Bundle, even if live CMS still has the old name. */
export function presentBundlePackage<T extends { id: string; name: string; summary: string; includes: string[] }>(
  pkg: T,
): T {
  if (pkg.id !== "remote-drop") return pkg;
  return {
    ...pkg,
    name: "Complete Bundle",
    summary: pkg.summary.replace(/beat lease,\s*/i, "").replace(/\s{2,}/g, " ").trim(),
    includes: pkg.includes.filter((line) => !isBasicBeatLeaseLine(line)),
  };
}
