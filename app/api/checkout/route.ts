import { licenseById } from "@/lib/catalog";
import { lookupValidNewsletterPromo } from "@/lib/newsletter-promo";
import { resolveBeatPrice } from "@/lib/custom-beat-prices";
import {
  metaPrice,
  multiBeatDiscountDollars,
  roundMoney,
  sheetFromSettings,
  type LicensePriceSheet,
} from "@/lib/pricing";
import { applyPromoToUnitPrice, normalizePromoCode, promoAppliesToCategory } from "@/lib/promo";
import { DEFAULT_SITE_SETTINGS, type SiteSettings } from "@/lib/site-cms";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  dollarsToCents,
  getStripe,
  isStripeConfigured,
  mapStripeError,
  truncateStripeMeta,
} from "@/lib/stripe";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import {
  lookupValidStudioPromo,
  releaseStudioPromoUse,
  reserveStudioPromoUse,
  studioPromoIdFromPromotionCodeId,
} from "@/lib/studio-promo";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import { insertActivity, insertOrder } from "@/lib/supabase/studio";
import type { LicenseId } from "@/lib/types";
import { isPubliclyUnavailable } from "@/lib/visibility";
import { createClientOrNull } from "@/utils/supabase/server";
import type Stripe from "stripe";

type CartLine = {
  beatId: string;
  title: string;
  license: LicenseId;
  /** Ignored — price is resolved server-side. */
  price?: number;
};

const LICENSE_IDS = new Set<LicenseId>(["basic", "premium", "exclusive"]);

type ResolvedCartLine = {
  beatId: string;
  title: string;
  license: LicenseId;
  price: number;
  regular: number;
};

async function loadCheckoutSettings(): Promise<SiteSettings> {
  try {
    const { loadSettings } = await import("@/lib/owner-cms-server");
    const admin = createServiceRoleClient() ?? createAdminClient();
    if (!admin) return DEFAULT_SITE_SETTINGS;
    return await loadSettings(admin);
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

async function resolveBeatLicenseRegular(
  beatId: string,
  license: LicenseId,
  sheet: LicensePriceSheet,
): Promise<{ regular: number; salePrice: number | null }> {
  const sheetPrice =
    license === "basic" ? sheet.basic : license === "premium" ? sheet.premium : sheet.exclusive;

  const admin = createServiceRoleClient() ?? createAdminClient();
  if (!admin) return { regular: sheetPrice, salePrice: null };

  const bareId = beatId.startsWith("upload-") ? beatId.slice("upload-".length) : beatId;

  if (beatId.startsWith("upload-")) {
    const { data } = await admin
      .from("uploads")
      .select("title,metadata,status,is_hidden,hidden_at,deleted_at")
      .eq("id", bareId)
      .eq("status", "published")
      .maybeSingle();
    if (!data || isPubliclyUnavailable(data)) {
      return { regular: sheetPrice, salePrice: null };
    }
    const meta =
      data.metadata && typeof data.metadata === "object"
        ? (data.metadata as Record<string, unknown>)
        : {};
    const key =
      license === "basic" ? "price_basic" : license === "premium" ? "price_premium" : "price_exclusive";
    const n = metaPrice(meta, key);
    return { regular: n ?? sheetPrice, salePrice: metaPrice(meta, "sale_price") };
  }

  const { data } = await admin
    .from("beats")
    .select("title,price_basic,price_premium,price_exclusive,is_published,is_hidden,hidden_at,deleted_at")
    .eq("id", bareId)
    .maybeSingle();
  if (!data || data.is_published === false || isPubliclyUnavailable(data)) {
    return { regular: sheetPrice, salePrice: null };
  }
  const col =
    license === "basic"
      ? data.price_basic
      : license === "premium"
        ? data.price_premium
        : data.price_exclusive;
  const n = Number(col);
  return {
    regular: Number.isFinite(n) && n > 0 ? roundMoney(n) : sheetPrice,
    salePrice: null,
  };
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "checkout", 20, 10 * 60 * 1000);
  if (limited) return limited;

  let reservedStudioPromoId: string | null = null;
  try {
    const body = (await request.json().catch(() => null)) as {
      items?: CartLine[];
      mastering?: boolean;
      masteringAddon?: boolean;
      masterJobId?: string;
      email?: string;
      legalName?: string;
      dob?: string;
      promoCode?: string;
      promotionCodeId?: string;
    } | null;

    const items = Array.isArray(body?.items) ? body.items : [];
    const mastering = Boolean(body?.mastering ?? body?.masteringAddon);
    const masterJobId = typeof body?.masterJobId === "string" ? body.masterJobId.trim() : "";
    if (mastering && !masterJobId) {
      return Response.json(
        { ok: false, error: "Upload the mix for Instant AI Master before checkout." },
        { status: 400 },
      );
    }
    if (mastering && masterJobId) {
      const { getInstantMasterJob } = await import("@/lib/instant-master-jobs");
      const job = await getInstantMasterJob(masterJobId);
      if (!job) {
        return Response.json({ ok: false, error: "Instant AI Master upload was not found." }, { status: 400 });
      }
    }
    const promoCode = normalizePromoCode(typeof body?.promoCode === "string" ? body.promoCode : "");
    const promotionCodeId =
      typeof body?.promotionCodeId === "string" ? body.promotionCodeId.trim() : "";
    const legalName = typeof body?.legalName === "string" ? body.legalName.trim().slice(0, 120) : "";
    const dob = typeof body?.dob === "string" ? body.dob.trim() : "";

    if (items.length === 0) {
      return Response.json({ ok: false, error: "Cart is empty." }, { status: 400 });
    }

    // Licensee PII is required at checkout only — stored on session metadata / owner emails, never public APIs.
    if (legalName.length < 2) {
      return Response.json({ ok: false, error: "Enter your full legal name for the license record." }, { status: 400 });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      return Response.json({ ok: false, error: "Date of birth must be YYYY-MM-DD." }, { status: 400 });
    }

    for (const item of items) {
      if (!item?.beatId || !item?.title) {
        return Response.json({ ok: false, error: "Cart items are invalid." }, { status: 400 });
      }
      if (!LICENSE_IDS.has(item.license)) {
        return Response.json(
          { ok: false, error: "Pick a Basic, Premium, or Exclusive lease for each beat." },
          { status: 400 },
        );
      }
      try {
        licenseById(item.license);
      } catch {
        return Response.json({ ok: false, error: "Unknown license tier." }, { status: 400 });
      }
    }

    const settings = await loadCheckoutSettings();
    const priceSheet = sheetFromSettings(settings);

    const supabase = await createClientOrNull();
    const {
      data: { user },
    } = supabase ? await supabase.auth.getUser() : { data: { user: null } };

    const earlyEmail =
      (typeof body?.email === "string" && body.email.trim()) || user?.email || undefined;

    const pricedItems: ResolvedCartLine[] = [];
    for (const item of items) {
      const { regular, salePrice } = await resolveBeatLicenseRegular(item.beatId, item.license, priceSheet);
      const priced = await resolveBeatPrice({
        beatId: item.beatId,
        tier: item.license,
        buyerUserId: user?.id ?? null,
        buyerEmail: earlyEmail ?? null,
        beat: {
          id: item.beatId,
          priceBasic: item.license === "basic" ? regular : null,
          pricePremium: item.license === "premium" ? regular : null,
          priceExclusive: item.license === "exclusive" ? regular : null,
          salePrice,
        },
        settings,
      });
      // Free ($0) custom overrides are allowed; invalid NaN is not.
      if (!Number.isFinite(priced.amount) || priced.amount < 0) {
        return Response.json({ ok: false, error: "Cart prices are invalid." }, { status: 400 });
      }
      if (priced.amount <= 0 && priced.source !== "custom") {
        return Response.json({ ok: false, error: "Cart prices are invalid." }, { status: 400 });
      }
      pricedItems.push({
        beatId: item.beatId,
        title: item.title.slice(0, 120),
        license: item.license,
        price: priced.amount,
        regular: priced.regular,
      });
    }

    // Apply multi-beat discount across lease lines (after per-item sale).
    const beatSubtotal = pricedItems.reduce((sum, item) => sum + item.price, 0);
    const multiDiscount = multiBeatDiscountDollars(
      beatSubtotal,
      pricedItems.length,
      priceSheet.multiBeatDiscountPct,
    );
    if (multiDiscount > 0 && beatSubtotal > 0) {
      let allocated = 0;
      pricedItems.forEach((item, index) => {
        if (index === pricedItems.length - 1) {
          item.price = roundMoney(Math.max(0.5, item.price - (multiDiscount - allocated)));
          return;
        }
        const share = roundMoney((item.price / beatSubtotal) * multiDiscount);
        allocated = roundMoney(allocated + share);
        item.price = roundMoney(Math.max(0.5, item.price - share));
      });
    }

    const siteUrl = getConfiguredSiteUrl();
    const successUrl = mastering && masterJobId
      ? `${siteUrl}/book?masterJob=${encodeURIComponent(masterJobId)}&checkout=success`
      : `${siteUrl}/studio?tab=orders&checkout=success`;
    const cancelUrl = `${siteUrl}/beats?checkout=cancel`;

    const customerEmail = earlyEmail;

    // Resolve studio / newsletter / Stripe promo before charging.
    let studioPromoId: string | null = studioPromoIdFromPromotionCodeId(promotionCodeId);
    let studioPromoLabel: string | null = null;
    let appliedStudio = false;

    if (promoCode) {
      const studio = await lookupValidStudioPromo(promoCode, { categories: ["beats"] });
      if (studio) {
        if (!promoAppliesToCategory(studio.row.applies_to, "beats")) {
          return Response.json(
            { ok: false, error: "That promo code does not apply to items in your cart." },
            { status: 400 },
          );
        }
        for (const item of pricedItems) {
          item.price = applyPromoToUnitPrice(item.price, studio.promo);
        }
        studioPromoId = studio.row.id;
        studioPromoLabel = studio.promo.label;
        appliedStudio = true;
      } else if (promotionCodeId.startsWith("studio_")) {
        return Response.json(
          { ok: false, error: "That promo code is invalid, used, or expired." },
          { status: 400 },
        );
      }
    }

    const masteringAmount = mastering ? roundMoney(priceSheet.mastering) : 0;
    const beatsTotal = roundMoney(pricedItems.reduce((sum, item) => sum + item.price, 0));
    const orderTotal = roundMoney(beatsTotal + masteringAmount);

    // $0 / Free promo: reserve the use before recording the order.
    if (orderTotal <= 0) {
      if (promoCode && !appliedStudio) {
        const newsletter = await lookupValidNewsletterPromo(promoCode);
        if (!newsletter) {
          return Response.json(
            { ok: false, error: "That promo code is invalid or expired." },
            { status: 400 },
          );
        }
      }

      if (studioPromoId) {
        const bumped = await reserveStudioPromoUse(studioPromoId);
        if (!bumped) {
          return Response.json(
            { ok: false, error: "That promo code is invalid, used, or expired." },
            { status: 400 },
          );
        }
        reservedStudioPromoId = studioPromoId;
      }

      const orderNumber = `#10K-FREE-${Date.now().toString(36).toUpperCase().slice(-8)}`;
      const labels = pricedItems.map((item) => {
        const license = licenseById(item.license);
        return `${item.title} · ${license.name} · Free`;
      });
      if (mastering) labels.push("Instant AI Mastering · Free");

      const admin = createServiceRoleClient() ?? createAdminClient();
      if (admin && user?.id) {
        try {
          await insertOrder(admin, {
            userId: user.id,
            orderNumber,
            items: labels,
            totalAmount: 0,
            status: "paid",
          });
        } catch (err) {
          console.error("[checkout:free] order", err);
          if (reservedStudioPromoId) {
            await releaseStudioPromoUse(reservedStudioPromoId);
            reservedStudioPromoId = null;
          }
          return Response.json({ ok: false, error: "Could not record the free order." }, { status: 500 });
        }
        await insertActivity(admin, user.id, {
          kind: "order",
          title: `Order ${orderNumber} paid`,
          detail: `${labels.join(" · ")} · $0.00 (promo ${promoCode || "free"})`,
        }).catch(() => undefined);
      }

      console.info("[checkout:free] completed", {
        items: pricedItems.map((item) => `${item.title}:${item.license}:0`),
        mastering,
        promo: promoCode || null,
        userId: user?.id ?? null,
        email: customerEmail ?? null,
        orderNumber,
      });

      return Response.json({
        ok: true,
        free: true,
        stubbed: false,
        url: `${successUrl}&free=1`,
        orderNumber,
        message: studioPromoLabel
          ? `Free order with ${promoCode} (${studioPromoLabel}). Redirecting to Your studio orders.`
          : "Free order completed. Redirecting to Your studio orders.",
      });
    }

    if (!isStripeConfigured()) {
      let stubLabel: string | null = studioPromoLabel;
      if (promoCode && !appliedStudio) {
        const newsletter = await lookupValidNewsletterPromo(promoCode);
        if (!newsletter) {
          return Response.json(
            { ok: false, error: "That promo code is invalid or expired." },
            { status: 400 },
          );
        }
        stubLabel = newsletter.label;
      }
      console.info("[stripe:stub] checkout payment", {
        items: pricedItems.map((item) => `${item.title}:${item.license}:${item.price}`),
        mastering,
        promo: promoCode || null,
        userId: user?.id ?? null,
        email: customerEmail ?? null,
      });
      return Response.json({
        ok: true,
        stubbed: true,
        url: successUrl,
        message: stubLabel
          ? `Stripe stubbed — ${stubLabel} noted for ${promoCode}. Redirecting to Your studio orders.`
          : "Stripe secret key missing — stubbed local checkout.",
      });
    }

    const stripe = getStripe();
    if (!stripe) {
      return Response.json({ ok: false, error: "Stripe is not available." }, { status: 500 });
    }

    // Stripe requires unit_amount >= 1; free path above already handled $0.
    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = pricedItems.map((item) => {
      const license = licenseById(item.license);
      const unitAmount = Math.max(1, dollarsToCents(item.price));
      return {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: unitAmount,
          product_data: {
            name: truncateStripeMeta(`${item.title} · ${license.name}`, 120),
            description: truncateStripeMeta(license.detail || license.blurb, 200),
            metadata: {
              beatId: truncateStripeMeta(item.beatId, 40),
              license: item.license,
            },
          },
        },
      };
    });

    if (mastering) {
      const masteringCents = Math.max(1, dollarsToCents(priceSheet.mastering));
      lineItems.push({
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: masteringCents,
          product_data: {
            name: "Instant AI Mastering",
            description: "Quick loudness pass when you cannot wait on a studio turnaround",
            metadata: {
              beatId: "mastering",
              license: "addon",
            },
          },
        },
      });
    }

    // Studio promos already baked into unit prices — never pass studio_/newsletter_/stub_ to Stripe.
    let resolvedPromotionId =
      promotionCodeId.startsWith("stub_") ||
      promotionCodeId.startsWith("newsletter_") ||
      promotionCodeId.startsWith("studio_") ||
      appliedStudio
        ? ""
        : promotionCodeId;

    if (promoCode && !appliedStudio) {
      const newsletter = await lookupValidNewsletterPromo(promoCode);
      // Prefer DB validation for 10K- newsletter codes (unused + not expired).
      if (promoCode.startsWith("10K-") || newsletter) {
        if (!newsletter) {
          return Response.json(
            { ok: false, error: "That promo code is invalid, used, or expired." },
            { status: 400 },
          );
        }
        if (newsletter.promotionCodeId.startsWith("promo_")) {
          resolvedPromotionId = newsletter.promotionCodeId;
        } else if (newsletter.promotionCodeId && !newsletter.promotionCodeId.startsWith("newsletter_")) {
          resolvedPromotionId = newsletter.promotionCodeId;
        }
      }
    }

    if (!resolvedPromotionId && promoCode && !appliedStudio) {
      try {
        const listed = await stripe.promotionCodes.list({ code: promoCode, active: true, limit: 1 });
        const match = listed.data[0];
        if (!match) {
          return Response.json(
            { ok: false, error: "That promo code is invalid or expired." },
            { status: 400 },
          );
        }
        if (match.expires_at && match.expires_at * 1000 <= Date.now()) {
          return Response.json(
            { ok: false, error: "That promo code is invalid or expired." },
            { status: 400 },
          );
        }
        resolvedPromotionId = match.id;
      } catch (err) {
        const mapped = mapStripeError(err, "cart.promo");
        return Response.json({ ok: false, error: mapped.error }, { status: mapped.status });
      }
    }

    // Keep session metadata well under Stripe's 500-char-per-value limit.
    const compactItems = pricedItems.map((item) => ({
      b: item.beatId,
      l: item.license,
      p: item.price,
    }));
    let itemsMeta = JSON.stringify(compactItems);
    if (itemsMeta.length > 490) {
      itemsMeta = truncateStripeMeta(
        JSON.stringify(compactItems.map((item) => `${item.b}:${item.l}`)),
      );
    }

    if (studioPromoId) {
      const reserved = await reserveStudioPromoUse(studioPromoId);
      if (!reserved) {
        return Response.json(
          { ok: false, error: "That promo code is invalid, used, or expired." },
          { status: 400 },
        );
      }
      reservedStudioPromoId = studioPromoId;
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: lineItems,
      success_url: successUrl,
      cancel_url: cancelUrl,
      customer_email: customerEmail,
      client_reference_id: user?.id || undefined,
      ...(resolvedPromotionId ? { discounts: [{ promotion_code: resolvedPromotionId }] } : {}),
      metadata: {
        kind: "cart",
        userId: user?.id ?? "",
        email: truncateStripeMeta(customerEmail || "", 120),
        legalName: truncateStripeMeta(legalName || "", 120),
        dob: truncateStripeMeta(dob || "", 20),
        mastering: mastering ? "1" : "0",
        ...(mastering ? { masteringCents: String(Math.max(1, dollarsToCents(priceSheet.mastering))) } : {}),
        masterJobId: truncateStripeMeta(masterJobId || "", 40),
        promoCode: truncateStripeMeta(promoCode || "", 40),
        studioPromoId: truncateStripeMeta(studioPromoId || "", 40),
        studioPromoReserved: reservedStudioPromoId ? "1" : "0",
        items: itemsMeta,
      },
    });

    if (!session.url) {
      console.error("[stripe:cart] session missing url", {
        userId: user?.id ?? null,
        sessionId: session.id,
      });
      if (reservedStudioPromoId) {
        await releaseStudioPromoUse(reservedStudioPromoId);
        reservedStudioPromoId = null;
      }
      return Response.json({ ok: false, error: "Stripe did not return a checkout URL." }, { status: 502 });
    }

    console.info("[stripe:cart] session created", {
      userId: user?.id ?? null,
      email: customerEmail ?? null,
      itemCount: pricedItems.length,
      mastering,
      sessionId: session.id,
      studioPromo: Boolean(studioPromoId),
    });

    reservedStudioPromoId = null;
    return Response.json({ ok: true, stubbed: false, url: session.url, sessionId: session.id });
  } catch (err) {
    if (reservedStudioPromoId) await releaseStudioPromoUse(reservedStudioPromoId);
    const mapped = mapStripeError(err, "cart.session");
    return Response.json({ ok: false, error: mapped.error }, { status: mapped.status });
  }
}
