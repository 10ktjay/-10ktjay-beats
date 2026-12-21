import {
  resolveBeatTierPrice,
  roundMoney,
  type BeatPriceFields,
  type PricedAmount,
} from "@/lib/pricing";
import type { SiteSettings } from "@/lib/site-cms";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import type { LicenseId } from "@/lib/types";
import type { SupabaseClient } from "@supabase/supabase-js";

export type CustomBeatPriceRow = {
  id: string;
  buyer_email: string | null;
  buyer_user_id: string | null;
  beat_id: string | null;
  license_tier: string | null;
  custom_price_cents: number;
  expires_at: string | null;
  created_by: string | null;
  created_at: string;
};

export type ResolveBeatPriceInput = {
  beatId: string;
  tier: LicenseId;
  buyerUserId?: string | null;
  buyerEmail?: string | null;
  beat?: BeatPriceFields | null;
  settings?: SiteSettings | null;
  now?: number;
  /** Optional injected admin client (tests / callers that already hold one). */
  admin?: SupabaseClient | null;
};

export type ResolvedBeatPrice = PricedAmount & {
  source: "custom" | "sale" | "tier";
  customPriceId?: string | null;
};

function normalizeEmail(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function normalizeBeatId(beatId: string): string {
  const id = (beatId || "").trim();
  if (id.startsWith("upload-")) return id.slice("upload-".length);
  return id;
}

function isExpired(expiresAt: string | null | undefined, now: number): boolean {
  if (!expiresAt) return false;
  const ts = Date.parse(expiresAt);
  if (!Number.isFinite(ts)) return false;
  return ts <= now;
}

/** Specificity: beat+tier > beat > tier > buyer-wide. */
function scoreOverride(row: CustomBeatPriceRow, beatId: string, tier: LicenseId): number {
  const bare = normalizeBeatId(beatId);
  const rowBeat = (row.beat_id ?? "").trim();
  const rowTier = (row.license_tier ?? "").trim().toLowerCase();
  const beatMatch = !rowBeat || rowBeat === beatId || rowBeat === bare || `upload-${rowBeat}` === beatId;
  if (rowBeat && !beatMatch) return -1;
  if (rowTier && rowTier !== tier) return -1;
  let score = 0;
  if (rowBeat) score += 2;
  if (rowTier) score += 1;
  return score;
}

function pickBestOverride(
  rows: CustomBeatPriceRow[],
  beatId: string,
  tier: LicenseId,
  now: number,
): CustomBeatPriceRow | null {
  let best: CustomBeatPriceRow | null = null;
  let bestScore = -1;
  for (const row of rows) {
    if (isExpired(row.expires_at, now)) continue;
    const score = scoreOverride(row, beatId, tier);
    if (score < 0) continue;
    if (score > bestScore) {
      best = row;
      bestScore = score;
    }
  }
  return best;
}

export async function loadBuyerCustomBeatPrices(input: {
  buyerUserId?: string | null;
  buyerEmail?: string | null;
  admin?: SupabaseClient | null;
}): Promise<CustomBeatPriceRow[]> {
  const email = normalizeEmail(input.buyerEmail);
  const userId = (input.buyerUserId ?? "").trim();
  if (!email && !userId) return [];

  const admin = input.admin ?? createServiceRoleClient() ?? createAdminClient();
  if (!admin) return [];

  // Fetch by user id and/or email, then merge unique by id.
  const rows: CustomBeatPriceRow[] = [];
  const seen = new Set<string>();

  if (userId) {
    const { data, error } = await admin
      .from("custom_beat_prices")
      .select(
        "id,buyer_email,buyer_user_id,beat_id,license_tier,custom_price_cents,expires_at,created_by,created_at",
      )
      .eq("buyer_user_id", userId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      // Table / RLS may lag prod — never fail the catalog over optional overrides.
      console.error("[custom-beat-prices]", error.message);
    }
    for (const row of data ?? []) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      rows.push(row as CustomBeatPriceRow);
    }
  }

  if (email) {
    const { data, error } = await admin
      .from("custom_beat_prices")
      .select(
        "id,buyer_email,buyer_user_id,beat_id,license_tier,custom_price_cents,expires_at,created_by,created_at",
      )
      .ilike("buyer_email", email)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      console.error("[custom-beat-prices]", error.message);
    }
    for (const row of data ?? []) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      rows.push(row as CustomBeatPriceRow);
    }
  }

  return rows;
}

/**
 * Resolve beat lease price for a buyer: custom override first, then sale/tier.
 * Does not apply promo codes (those stay in checkout).
 */
export async function resolveBeatPrice(input: ResolveBeatPriceInput): Promise<ResolvedBeatPrice> {
  const now = input.now ?? Date.now();
  const beatFields: BeatPriceFields = {
    id: input.beatId,
    priceBasic: input.beat?.priceBasic,
    pricePremium: input.beat?.pricePremium,
    priceExclusive: input.beat?.priceExclusive,
    salePrice: input.beat?.salePrice,
  };

  const buyerRows = await loadBuyerCustomBeatPrices({
    buyerUserId: input.buyerUserId,
    buyerEmail: input.buyerEmail,
    admin: input.admin,
  });
  const override = pickBestOverride(buyerRows, input.beatId, input.tier, now);
  if (override) {
    const amount = roundMoney(Math.max(0, Number(override.custom_price_cents) || 0) / 100);
    const tierPriced = resolveBeatTierPrice(beatFields, input.tier, input.settings, now);
    return {
      regular: tierPriced.regular,
      amount,
      onSale: amount < tierPriced.regular,
      label: amount < tierPriced.regular ? "CUSTOM" : "",
      source: "custom",
      customPriceId: override.id,
    };
  }

  const priced = resolveBeatTierPrice(beatFields, input.tier, input.settings, now);
  return {
    ...priced,
    source: priced.onSale ? "sale" : "tier",
    customPriceId: null,
  };
}

export function serializeCustomBeatPrice(row: CustomBeatPriceRow) {
  return {
    id: row.id,
    buyer_email: row.buyer_email,
    buyer_user_id: row.buyer_user_id,
    beat_id: row.beat_id,
    license_tier: row.license_tier,
    custom_price_cents: row.custom_price_cents,
    custom_price: roundMoney((Number(row.custom_price_cents) || 0) / 100),
    expires_at: row.expires_at,
    created_by: row.created_by,
    created_at: row.created_at,
  };
}

export type SerializedCustomBeatPrice = ReturnType<typeof serializeCustomBeatPrice>;

/** Client-side: apply the best matching buyer override onto a sale/tier priced amount. */
export function applyBuyerCustomPrice(
  priced: PricedAmount,
  overrides: SerializedCustomBeatPrice[] | CustomBeatPriceRow[] | null | undefined,
  beatId: string,
  tier: LicenseId,
  now = Date.now(),
): ResolvedBeatPrice {
  if (!overrides?.length) {
    return { ...priced, source: priced.onSale ? "sale" : "tier", customPriceId: null };
  }
  const rows = overrides.map((row) => ({
    id: row.id,
    buyer_email: row.buyer_email,
    buyer_user_id: row.buyer_user_id,
    beat_id: row.beat_id,
    license_tier: row.license_tier,
    custom_price_cents: row.custom_price_cents,
    expires_at: row.expires_at,
    created_by: "created_by" in row ? (row.created_by as string | null) : null,
    created_at: row.created_at,
  })) as CustomBeatPriceRow[];
  const override = pickBestOverride(rows, beatId, tier, now);
  if (!override) {
    return { ...priced, source: priced.onSale ? "sale" : "tier", customPriceId: null };
  }
  const amount = roundMoney(Math.max(0, Number(override.custom_price_cents) || 0) / 100);
  return {
    regular: priced.regular,
    amount,
    onSale: amount < priced.regular,
    label: amount < priced.regular ? "CUSTOM" : "",
    source: "custom",
    customPriceId: override.id,
  };
}

export function resolveBeatTierPriceForBuyer(
  beat: BeatPriceFields | null | undefined,
  license: LicenseId,
  settings: SiteSettings | null | undefined,
  overrides: SerializedCustomBeatPrice[] | CustomBeatPriceRow[] | null | undefined,
  now = Date.now(),
): ResolvedBeatPrice {
  const priced = resolveBeatTierPrice(beat, license, settings, now);
  return applyBuyerCustomPrice(priced, overrides, beat?.id ?? "", license, now);
}
