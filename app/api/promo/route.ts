import { lookupValidNewsletterPromo } from "@/lib/newsletter-promo";
import { normalizePromoCode, promoAppliesToCategory, type AppliedPromo } from "@/lib/promo";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import {
  lookupValidStudioPromo,
  mapStudioPromoRow,
  studioPromoRejection,
} from "@/lib/studio-promo";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    code?: unknown;
    categories?: unknown;
  } | null;
  const raw = typeof body?.code === "string" ? body.code : "";
  const code = normalizePromoCode(raw);
  if (!code) {
    return Response.json({ ok: false, error: "Enter a promo code." }, { status: 400 });
  }

  const categories = Array.isArray(body?.categories)
    ? body.categories.map((c) => String(c))
    : ["beats"];

  // Owner Command Center promo_codes (SAVE20, custom free codes, etc.)
  const studio = await lookupValidStudioPromo(code, { categories });
  if (studio) {
    return Response.json({
      ok: true,
      stubbed: true,
      promo: studio.promo,
    });
  }

  // Explicit rejection when the code exists but is expired/maxed/inactive/wrong category.
  const db = createServiceRoleClient() ?? createAdminClient();
  if (db) {
    const { data } = await db.from("promo_codes").select("*").eq("code", code).maybeSingle();
    if (data) {
      const row = mapStudioPromoRow(data as Record<string, unknown>);
      const rejection = studioPromoRejection(row);
      if (rejection) {
        return Response.json({ ok: false, error: rejection }, { status: 404 });
      }
      const applies = categories.some((cat) => promoAppliesToCategory(row.applies_to, cat));
      if (!applies) {
        return Response.json(
          { ok: false, error: "That promo code does not apply to items in your cart." },
          { status: 400 },
        );
      }
    }
  }

  // Newsletter codes: server DB is source of truth (unused + not expired).
  const newsletter = await lookupValidNewsletterPromo(code);
  if (newsletter) {
    return Response.json({
      ok: true,
      stubbed: !isStripeConfigured() || newsletter.promotionCodeId.startsWith("newsletter_"),
      promo: newsletter,
    });
  }

  if (!isStripeConfigured()) {
    return Response.json(
      { ok: false, error: "That promo code is invalid or expired." },
      { status: 404 },
    );
  }

  const stripe = getStripe();
  if (!stripe) {
    return Response.json({ ok: false, error: "Stripe is not available." }, { status: 500 });
  }

  try {
    const listed = await stripe.promotionCodes.list({
      code,
      active: true,
      limit: 1,
      expand: ["data.promotion.coupon"],
    });
    const match = listed.data[0];
    if (!match || !match.active) {
      return Response.json({ ok: false, error: "That promo code is invalid or expired." }, { status: 404 });
    }

    if (match.expires_at && match.expires_at * 1000 <= Date.now()) {
      return Response.json({ ok: false, error: "That promo code is invalid or expired." }, { status: 404 });
    }

    const couponRaw = match.promotion?.coupon;
    const coupon =
      typeof couponRaw === "object" && couponRaw && "id" in couponRaw
        ? couponRaw
        : typeof couponRaw === "string"
          ? await stripe.coupons.retrieve(couponRaw)
          : null;

    const percentOff = coupon && typeof coupon.percent_off === "number" ? coupon.percent_off : null;
    const amountOffCents = coupon && typeof coupon.amount_off === "number" ? coupon.amount_off : null;
    const amountOff = amountOffCents != null ? amountOffCents / 100 : null;

    const promo: AppliedPromo = {
      code: match.code,
      promotionCodeId: match.id,
      percentOff,
      amountOff,
      discountType: "percent",
      label:
        percentOff != null
          ? `${percentOff}% off`
          : amountOff != null
            ? `$${amountOff.toFixed(2)} off`
            : match.code,
    };

    return Response.json({ ok: true, stubbed: false, promo });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not validate that promo code.";
    return Response.json({ ok: false, error: message }, { status: 502 });
  }
}
