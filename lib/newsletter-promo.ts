import { randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { normalizePromoCode, type AppliedPromo } from "@/lib/promo";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";

export const NEWSLETTER_DISCOUNT_PERCENT = 20;
export const NEWSLETTER_TTL_MS = 24 * 60 * 60 * 1000;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DEFAULT_COUPON_ID = "newsletter_20_once";

export type NewsletterPromoRow = {
  id: string;
  email: string;
  code: string;
  discount: number;
  is_used: boolean;
  expires_at: string;
  stripe_promo_id: string | null;
};

function adminDb(): SupabaseClient | null {
  return createServiceRoleClient() ?? createAdminClient();
}

export function generateNewsletterCode() {
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return `10K-${suffix}`;
}

export function newsletterExpiresAt(from = new Date()) {
  return new Date(from.getTime() + NEWSLETTER_TTL_MS);
}

function rowToApplied(row: NewsletterPromoRow): AppliedPromo {
  const percent = Number(row.discount);
  return {
    code: normalizePromoCode(row.code),
    promotionCodeId: row.stripe_promo_id || `newsletter_${row.id}`,
    percentOff: Number.isFinite(percent) && percent > 0 ? percent : NEWSLETTER_DISCOUNT_PERCENT,
    amountOff: null,
    label: `${Number.isFinite(percent) ? percent : NEWSLETTER_DISCOUNT_PERCENT}% off`,
  };
}

export async function findActiveNewsletterPromoByEmail(email: string) {
  const db = adminDb();
  if (!db) return null;
  const normalized = email.trim().toLowerCase();
  const nowIso = new Date().toISOString();
  const { data, error } = await db
    .from("newsletter_promo_codes")
    .select("id,email,code,discount,is_used,expires_at,stripe_promo_id")
    .eq("email", normalized)
    .eq("is_used", false)
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return data as NewsletterPromoRow;
}

export async function lookupValidNewsletterPromo(code: string): Promise<AppliedPromo | null> {
  const db = adminDb();
  if (!db) return null;
  const normalized = normalizePromoCode(code);
  if (!normalized) return null;

  const { data, error } = await db
    .from("newsletter_promo_codes")
    .select("id,email,code,discount,is_used,expires_at,stripe_promo_id")
    .eq("code", normalized)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as NewsletterPromoRow;
  if (row.is_used) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) return null;
  return rowToApplied(row);
}

async function ensureNewsletterCoupon(stripe: Stripe) {
  const couponId = process.env.STRIPE_NEWSLETTER_COUPON_ID?.trim() || DEFAULT_COUPON_ID;
  try {
    return await stripe.coupons.retrieve(couponId);
  } catch {
    return stripe.coupons.create({
      id: couponId,
      percent_off: NEWSLETTER_DISCOUNT_PERCENT,
      duration: "once",
      name: "Newsletter 20% (24h single-use)",
    });
  }
}

async function createStripePromotionCode(code: string, email: string, expiresAt: Date) {
  if (!isStripeConfigured()) {
    return { stripePromoId: null as string | null, stubbed: true as const };
  }
  const stripe = getStripe();
  if (!stripe) {
    return { stripePromoId: null as string | null, stubbed: true as const };
  }

  const coupon = await ensureNewsletterCoupon(stripe);
  const promo = await stripe.promotionCodes.create({
    promotion: { type: "coupon", coupon: coupon.id },
    code,
    max_redemptions: 1,
    expires_at: Math.floor(expiresAt.getTime() / 1000),
    metadata: {
      source: "newsletter",
      email: email.slice(0, 120),
    },
  });

  return { stripePromoId: promo.id, stubbed: false as const };
}

export type IssueNewsletterPromoResult =
  | { ok: true; alreadyIssued: true; code: string; expiresAt: string }
  | {
      ok: true;
      alreadyIssued: false;
      code: string;
      expiresAt: string;
      stripePromoId: string | null;
      stripeStubbed: boolean;
    }
  | { ok: false; error: string };

export async function issueNewsletterPromo(email: string): Promise<IssueNewsletterPromoResult> {
  const db = adminDb();
  if (!db) {
    return { ok: false, error: "Promo storage is not configured." };
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await findActiveNewsletterPromoByEmail(normalizedEmail);
  if (existing) {
    return {
      ok: true,
      alreadyIssued: true,
      code: existing.code,
      expiresAt: existing.expires_at,
    };
  }

  let code = generateNewsletterCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const expiresAt = newsletterExpiresAt();
    let stripePromoId: string | null = null;
    let stripeStubbed = true;

    try {
      const stripeResult = await createStripePromotionCode(code, normalizedEmail, expiresAt);
      stripePromoId = stripeResult.stripePromoId;
      stripeStubbed = stripeResult.stubbed;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not create Stripe promo.";
      // Collision on customer-facing code — retry with a new code.
      if (/already exists|duplicate|resource_already_exists/i.test(message)) {
        code = generateNewsletterCode();
        continue;
      }
      return { ok: false, error: message };
    }

    const { error } = await db.from("newsletter_promo_codes").insert({
      email: normalizedEmail,
      code,
      discount: NEWSLETTER_DISCOUNT_PERCENT,
      is_used: false,
      expires_at: expiresAt.toISOString(),
      stripe_promo_id: stripePromoId,
    });

    if (error) {
      if (/duplicate|unique/i.test(error.message)) {
        code = generateNewsletterCode();
        continue;
      }
      return { ok: false, error: error.message };
    }

    return {
      ok: true,
      alreadyIssued: false,
      code,
      expiresAt: expiresAt.toISOString(),
      stripePromoId,
      stripeStubbed,
    };
  }

  return { ok: false, error: "Could not allocate a unique promo code. Try again." };
}

export async function markNewsletterPromoUsed(code: string) {
  const normalized = normalizePromoCode(code);
  if (!normalized) return;
  const db = adminDb();
  if (!db) {
    console.info("[newsletter-promo] mark used skipped — no admin client");
    return;
  }
  const { error } = await db
    .from("newsletter_promo_codes")
    .update({ is_used: true })
    .eq("code", normalized)
    .eq("is_used", false);
  if (error) {
    console.error("[newsletter-promo] mark used failed", error.message);
  }
}
