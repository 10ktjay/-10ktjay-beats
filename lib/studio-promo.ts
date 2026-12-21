import type { SupabaseClient } from "@supabase/supabase-js";
import {
  applyPromoToUnitPrice,
  normalizePromoCode,
  promoAppliesToCategory,
  type AppliedPromo,
  type PromoAppliesTo,
  type PromoDiscountType,
} from "@/lib/promo";
import type { SaleCategoryId } from "@/lib/site-cms";
import { SALE_CATEGORIES } from "@/lib/site-cms";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";

const CATEGORY_IDS = new Set<string>(SALE_CATEGORIES.map((c) => c.id));

export type StudioPromoRow = {
  id: string;
  code: string;
  label: string;
  percent_off: number | null;
  amount_off: number | null;
  discount_type: PromoDiscountType;
  custom_price: number | null;
  applies_to: PromoAppliesTo;
  expires_at: string | null;
  max_uses: number | null;
  uses_count: number;
  is_active: boolean;
};

function adminDb(): SupabaseClient | null {
  return createServiceRoleClient() ?? createAdminClient();
}

export function parseAppliesTo(raw: unknown): PromoAppliesTo {
  if (raw == null) return ["all"];
  if (typeof raw === "string") {
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed || trimmed === "all") return ["all"];
    try {
      return parseAppliesTo(JSON.parse(trimmed));
    } catch {
      return CATEGORY_IDS.has(trimmed) ? [trimmed as SaleCategoryId] : ["all"];
    }
  }
  if (!Array.isArray(raw)) return ["all"];
  const values = raw.map((v) => String(v).trim().toLowerCase()).filter(Boolean);
  if (!values.length || values.includes("all")) return ["all"];
  const cats = values.filter((v): v is SaleCategoryId => CATEGORY_IDS.has(v));
  return cats.length ? cats : ["all"];
}

export function mapStudioPromoRow(row: Record<string, unknown>): StudioPromoRow {
  const discountType = row.discount_type === "custom" ? "custom" : "percent";
  const customRaw = row.custom_price;
  const customPrice =
    customRaw == null || customRaw === ""
      ? null
      : Number.isFinite(Number(customRaw))
        ? Number(customRaw)
        : null;
  const maxRaw = row.max_uses;
  const maxUses =
    maxRaw == null || maxRaw === ""
      ? null
      : Number.isFinite(Number(maxRaw))
        ? Math.max(0, Math.floor(Number(maxRaw)))
        : null;
  return {
    id: String(row.id),
    code: normalizePromoCode(String(row.code ?? "")),
    label: String(row.label ?? ""),
    percent_off: row.percent_off == null ? null : Number(row.percent_off),
    amount_off: row.amount_off == null ? null : Number(row.amount_off),
    discount_type: discountType,
    custom_price: customPrice,
    applies_to: parseAppliesTo(row.applies_to),
    expires_at: row.expires_at == null ? null : String(row.expires_at),
    max_uses: maxUses,
    uses_count: Math.max(0, Number(row.uses_count) || 0),
    is_active: row.is_active !== false,
  };
}

export function studioPromoIdFromPromotionCodeId(promotionCodeId: string) {
  if (!promotionCodeId.startsWith("studio_")) return null;
  return promotionCodeId.slice("studio_".length) || null;
}

export function isStudioPromoExpired(row: Pick<StudioPromoRow, "expires_at">, now = Date.now()) {
  if (!row.expires_at) return false;
  const ts = Date.parse(row.expires_at);
  if (!Number.isFinite(ts)) return false;
  return ts <= now;
}

export function isStudioPromoMaxed(row: Pick<StudioPromoRow, "max_uses" | "uses_count">) {
  const max = row.max_uses;
  if (max == null || max <= 0) return false;
  return row.uses_count >= max;
}

export function studioPromoRejection(row: StudioPromoRow, now = Date.now()): string | null {
  if (!row.is_active) return "That promo code is invalid or expired.";
  if (isStudioPromoExpired(row, now)) return "That promo code is invalid or expired.";
  if (isStudioPromoMaxed(row)) return "That promo code has reached its usage limit.";
  return null;
}

export function studioRowToApplied(row: StudioPromoRow): AppliedPromo {
  const discountType = row.discount_type === "custom" ? "custom" : "percent";
  const percentOff =
    discountType === "percent" && row.percent_off != null && Number.isFinite(row.percent_off)
      ? row.percent_off
      : null;
  const amountOff =
    discountType === "percent" && row.amount_off != null && Number.isFinite(row.amount_off)
      ? row.amount_off
      : null;
  const customPrice =
    discountType === "custom" && row.custom_price != null && Number.isFinite(row.custom_price)
      ? Math.max(0, row.custom_price)
      : discountType === "custom"
        ? 0
        : null;

  let label = row.label || row.code;
  if (discountType === "custom") {
    label = customPrice != null && customPrice <= 0 ? "Free" : `$${Number(customPrice ?? 0).toFixed(2)}`;
  } else if (percentOff != null) {
    label = `${percentOff}% off`;
  } else if (amountOff != null) {
    label = `$${amountOff.toFixed(2)} off`;
  }

  return {
    code: row.code,
    promotionCodeId: `studio_${row.id}`,
    percentOff,
    amountOff,
    customPrice,
    discountType,
    appliesTo: row.applies_to,
    label,
  };
}

export async function lookupValidStudioPromo(
  code: string,
  options?: { categories?: Array<SaleCategoryId | "all" | string>; now?: number },
): Promise<{ promo: AppliedPromo; row: StudioPromoRow } | null> {
  const db = adminDb();
  if (!db) return null;
  const normalized = normalizePromoCode(code);
  if (!normalized) return null;

  const { data, error } = await db.from("promo_codes").select("*").eq("code", normalized).maybeSingle();
  if (error || !data) return null;

  const row = mapStudioPromoRow(data as Record<string, unknown>);
  const rejection = studioPromoRejection(row, options?.now);
  if (rejection) return null;

  const categories = options?.categories?.length ? options.categories : ["beats"];
  const applies = categories.some((cat) => promoAppliesToCategory(row.applies_to, cat));
  if (!applies) return null;

  return { promo: studioRowToApplied(row), row };
}

function missingRpc(message: string) {
  return /does not exist|schema cache|could not find the function/i.test(message);
}

/** Atomic increment. One statement so two checkouts cannot both pass max_uses. */
export async function reserveStudioPromoUse(promoId: string): Promise<boolean> {
  const db = adminDb();
  if (!db || !promoId) return false;
  const { data, error } = await db.rpc("reserve_promo_use", { promo_id: promoId });
  if (!error) return data === true;
  if (missingRpc(error.message)) return incrementStudioPromoUses(promoId);
  console.error("[promo:reserve]", error.message);
  return false;
}

/** Give a reserved use back when Checkout is not created or the session expires unpaid. */
export async function releaseStudioPromoUse(promoId: string): Promise<void> {
  const db = adminDb();
  if (!db || !promoId) return;
  const { error } = await db.rpc("release_promo_use", { promo_id: promoId });
  if (!error) return;
  if (!missingRpc(error.message)) {
    console.error("[promo:release]", error.message);
    return;
  }
  const { data } = await db.from("promo_codes").select("uses_count").eq("id", promoId).maybeSingle();
  const current = Math.max(0, Number(data?.uses_count) || 0);
  if (current <= 0) return;
  await db
    .from("promo_codes")
    .update({ uses_count: current - 1, updated_at: new Date().toISOString() })
    .eq("id", promoId)
    .eq("uses_count", current);
}

export async function incrementStudioPromoUses(promoId: string): Promise<boolean> {
  const db = adminDb();
  if (!db || !promoId) return false;

  const { data, error } = await db.from("promo_codes").select("*").eq("id", promoId).maybeSingle();
  if (error || !data) return false;
  const row = mapStudioPromoRow(data as Record<string, unknown>);
  if (studioPromoRejection(row)) return false;

  const nextUses = row.uses_count + 1;
  let query = db
    .from("promo_codes")
    .update({ uses_count: nextUses, updated_at: new Date().toISOString() })
    .eq("id", promoId)
    .eq("uses_count", row.uses_count);

  if (row.max_uses != null && row.max_uses > 0) {
    query = query.lt("uses_count", row.max_uses);
  }

  const { data: updated, error: updateError } = await query.select("id").maybeSingle();
  if (updateError || !updated) return false;
  return true;
}

/** Apply studio (or AppliedPromo) pricing to each eligible unit; returns new unit prices. */
export function applyPromoToLinePrices(
  unitPrices: number[],
  promo: AppliedPromo | null,
  category: SaleCategoryId | string = "beats",
): number[] {
  if (!promo || !unitPrices.length) return unitPrices;
  if (!promoAppliesToCategory(promo.appliesTo ?? ["all"], category)) return unitPrices;
  return unitPrices.map((price) => applyPromoToUnitPrice(price, promo));
}
