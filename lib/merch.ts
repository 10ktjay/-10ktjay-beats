export const DEFAULT_MERCH_SIZES = ["S", "M", "L", "XL"] as const;

export const MERCH_FULFILLMENT_TYPES = ["self_ship", "pod", "third_party"] as const;
export type MerchFulfillmentType = (typeof MERCH_FULFILLMENT_TYPES)[number];

export const MERCH_FULFILLMENT_STATUSES = [
  "pending",
  "sent_to_provider",
  "failed",
  "shipped",
  "delivered",
] as const;
export type MerchFulfillmentStatus = (typeof MERCH_FULFILLMENT_STATUSES)[number];

export const MERCH_SELECT =
  "id,title,description,price_cents,sale_price_cents,on_sale,image_url,sizes,active,sort_order,created_at,updated_at";

export const MERCH_ADMIN_SELECT = `${MERCH_SELECT},fulfillment_type,fulfillment_provider,external_sku,fulfillment_webhook_url`;

export const MERCH_ORDER_SELECT =
  "id,merch_item_id,stripe_session_id,item_title,selected_option,quantity,amount_cents,customer_name,customer_email,shipping_address,fulfillment_type,fulfillment_provider,external_sku,external_order_id,fulfillment_status,fulfillment_error,tracking_number,created_at,updated_at";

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
  fulfillment_type: MerchFulfillmentType;
  fulfillment_provider: string | null;
  external_sku: string | null;
  fulfillment_webhook_url: string | null;
  created_at?: string;
  updated_at?: string;
};

export type MerchOrder = {
  id: string;
  merch_item_id: string | null;
  stripe_session_id: string | null;
  item_title: string;
  selected_option: string | null;
  quantity: number;
  amount_cents: number;
  customer_name: string | null;
  customer_email: string | null;
  shipping_address: unknown;
  fulfillment_type: MerchFulfillmentType;
  fulfillment_provider: string | null;
  external_sku: string | null;
  external_order_id: string | null;
  fulfillment_status: MerchFulfillmentStatus;
  fulfillment_error: string | null;
  tracking_number: string | null;
  created_at?: string;
  updated_at?: string;
};

export function parseFulfillmentType(value: unknown): MerchFulfillmentType | null {
  const raw = String(value ?? "").trim();
  if (raw === "self_ship" || raw === "pod" || raw === "third_party") return raw;
  return null;
}

export function parseFulfillmentStatus(value: unknown): MerchFulfillmentStatus | null {
  const raw = String(value ?? "").trim();
  if (
    raw === "pending" ||
    raw === "sent_to_provider" ||
    raw === "failed" ||
    raw === "shipped" ||
    raw === "delivered"
  ) {
    return raw;
  }
  return null;
}

export function fulfillmentTypeLabel(type: MerchFulfillmentType) {
  if (type === "pod") return "Print-on-Demand";
  if (type === "third_party") return "Third-Party / Dropship";
  return "Self-Ship";
}

export function fulfillmentStatusLabel(status: MerchFulfillmentStatus) {
  if (status === "sent_to_provider") return "Sent to provider";
  if (status === "failed") return "Failed";
  if (status === "shipped") return "Shipped";
  if (status === "delivered") return "Delivered";
  return "Pending";
}

/** HTTPS webhook only. Rejects credentials, localhost, and private hosts. */
export function safeMerchWebhookUrl(raw: unknown): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return null;
  if (host === "0.0.0.0" || host === "::1" || host === "metadata.google.internal") return null;
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const parts = ipv4.slice(1).map(Number);
    if (parts.some((n) => n > 255)) return null;
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return null;
    if (a === 169 && b === 254) return null;
    if (a === 192 && b === 168) return null;
    if (a === 172 && b >= 16 && b <= 31) return null;
  }
  return url.toString();
}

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
    fulfillment_type: parseFulfillmentType(row.fulfillment_type) ?? "self_ship",
    fulfillment_provider:
      typeof row.fulfillment_provider === "string" && row.fulfillment_provider.trim()
        ? row.fulfillment_provider.trim()
        : null,
    external_sku:
      typeof row.external_sku === "string" && row.external_sku.trim() ? row.external_sku.trim() : null,
    fulfillment_webhook_url:
      typeof row.fulfillment_webhook_url === "string" && row.fulfillment_webhook_url.trim()
        ? row.fulfillment_webhook_url.trim()
        : null,
    created_at: typeof row.created_at === "string" ? row.created_at : undefined,
    updated_at: typeof row.updated_at === "string" ? row.updated_at : undefined,
  };
}

export function mapMerchOrderRow(row: Record<string, unknown>): MerchOrder {
  const quantity = Number(row.quantity ?? 1);
  const amount = Number(row.amount_cents ?? 0);
  return {
    id: String(row.id),
    merch_item_id: typeof row.merch_item_id === "string" ? row.merch_item_id : null,
    stripe_session_id: typeof row.stripe_session_id === "string" ? row.stripe_session_id : null,
    item_title: String(row.item_title ?? "").trim() || "Merch item",
    selected_option:
      typeof row.selected_option === "string" && row.selected_option.trim()
        ? row.selected_option.trim()
        : null,
    quantity: Number.isFinite(quantity) && quantity > 0 ? Math.round(quantity) : 1,
    amount_cents: Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0,
    customer_name:
      typeof row.customer_name === "string" && row.customer_name.trim() ? row.customer_name.trim() : null,
    customer_email:
      typeof row.customer_email === "string" && row.customer_email.trim()
        ? row.customer_email.trim()
        : null,
    shipping_address: row.shipping_address ?? null,
    fulfillment_type: parseFulfillmentType(row.fulfillment_type) ?? "self_ship",
    fulfillment_provider:
      typeof row.fulfillment_provider === "string" && row.fulfillment_provider.trim()
        ? row.fulfillment_provider.trim()
        : null,
    external_sku:
      typeof row.external_sku === "string" && row.external_sku.trim() ? row.external_sku.trim() : null,
    external_order_id:
      typeof row.external_order_id === "string" && row.external_order_id.trim()
        ? row.external_order_id.trim()
        : null,
    fulfillment_status: parseFulfillmentStatus(row.fulfillment_status) ?? "pending",
    fulfillment_error:
      typeof row.fulfillment_error === "string" && row.fulfillment_error.trim()
        ? row.fulfillment_error.trim()
        : null,
    tracking_number:
      typeof row.tracking_number === "string" && row.tracking_number.trim()
        ? row.tracking_number.trim()
        : null,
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

/** Storefront copy for the Complete Release Bundle, even if live CMS still has an older name. */
export function presentBundlePackage<T extends { id: string; name: string; summary: string; includes: string[] }>(
  pkg: T,
): T {
  if (pkg.id !== "remote-drop") return pkg;
  return {
    ...pkg,
    name:
      !pkg.name || pkg.name === "Complete Video Clip Drop Bundle" || pkg.name === "Complete Bundle"
        ? "Complete Release Bundle"
        : pkg.name,
    summary: pkg.summary.replace(/beat lease,\s*/i, "").replace(/\s{2,}/g, " ").trim(),
    includes: pkg.includes.filter((line) => !isBasicBeatLeaseLine(line)),
  };
}
