import { licenseById } from "@/lib/catalog";
import { lookupValidNewsletterPromo } from "@/lib/newsletter-promo";
import { normalizePromoCode } from "@/lib/promo";
import { DEFAULT_SITE_SETTINGS } from "@/lib/site-cms";
import {
  dollarsToCents,
  getSiteUrl,
  getStripe,
  isStripeConfigured,
  mapStripeError,
  truncateStripeMeta,
} from "@/lib/stripe";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import type { LicenseId } from "@/lib/types";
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
};

async function loadLicensePriceSheet() {
  const defaults = {
    basic: DEFAULT_SITE_SETTINGS.license_basic,
    premium: DEFAULT_SITE_SETTINGS.license_premium,
    exclusive: DEFAULT_SITE_SETTINGS.license_exclusive,
    mastering: DEFAULT_SITE_SETTINGS.mastering_addon,
  };
  try {
    const { loadSettings } = await import("@/lib/owner-cms-server");
    const admin = createServiceRoleClient() ?? createAdminClient();
    if (!admin) return defaults;
    const settings = await loadSettings(admin);
    return {
      basic: Number(settings.license_basic) || defaults.basic,
      premium: Number(settings.license_premium) || defaults.premium,
      exclusive: Number(settings.license_exclusive) || defaults.exclusive,
      mastering: Number(settings.mastering_addon) || defaults.mastering,
    };
  } catch {
    return defaults;
  }
}

async function resolveBeatLicensePrice(
  beatId: string,
  license: LicenseId,
  sheet: Awaited<ReturnType<typeof loadLicensePriceSheet>>,
) {
  const sheetPrice =
    license === "basic" ? sheet.basic : license === "premium" ? sheet.premium : sheet.exclusive;

  // Prefer per-beat prices when present (uploads / beats table).
  const admin = createServiceRoleClient() ?? createAdminClient();
  if (!admin) return sheetPrice;

  const bareId = beatId.startsWith("upload-") ? beatId.slice("upload-".length) : beatId;

  if (beatId.startsWith("upload-")) {
    const { data } = await admin
      .from("uploads")
      .select("title,metadata,status")
      .eq("id", bareId)
      .eq("status", "published")
      .maybeSingle();
    const meta = data?.metadata && typeof data.metadata === "object" ? (data.metadata as Record<string, unknown>) : {};
    const key =
      license === "basic" ? "price_basic" : license === "premium" ? "price_premium" : "price_exclusive";
    const n = Number(meta[key]);
    if (Number.isFinite(n) && n > 0) return n;
    return sheetPrice;
  }

  const { data } = await admin
    .from("beats")
    .select("title,price_basic,price_premium,price_exclusive,is_published")
    .eq("id", bareId)
    .maybeSingle();
  if (!data) return sheetPrice;
  const col =
    license === "basic"
      ? data.price_basic
      : license === "premium"
        ? data.price_premium
        : data.price_exclusive;
  const n = Number(col);
  if (Number.isFinite(n) && n > 0) return n;
  return sheetPrice;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      items?: CartLine[];
      mastering?: boolean;
      masteringAddon?: boolean;
      email?: string;
      legalName?: string;
      dob?: string;
      promoCode?: string;
      promotionCodeId?: string;
    } | null;

    const items = Array.isArray(body?.items) ? body.items : [];
    const mastering = Boolean(body?.mastering ?? body?.masteringAddon);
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

    const priceSheet = await loadLicensePriceSheet();
    const pricedItems: ResolvedCartLine[] = [];
    for (const item of items) {
      const price = await resolveBeatLicensePrice(item.beatId, item.license, priceSheet);
      if (!Number.isFinite(price) || price <= 0) {
        return Response.json({ ok: false, error: "Cart prices are invalid." }, { status: 400 });
      }
      pricedItems.push({
        beatId: item.beatId,
        title: item.title.slice(0, 120),
        license: item.license,
        price,
      });
    }

    const siteUrl = getSiteUrl(request);
    const successUrl = `${siteUrl}/studio?tab=orders&checkout=success`;
    const cancelUrl = `${siteUrl}/beats?checkout=cancel`;

    const supabase = await createClientOrNull();
    const {
      data: { user },
    } = supabase ? await supabase.auth.getUser() : { data: { user: null } };

    const customerEmail =
      (typeof body?.email === "string" && body.email.trim()) || user?.email || undefined;

    if (!isStripeConfigured()) {
      let stubLabel: string | null = null;
      if (promoCode) {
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

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = pricedItems.map((item) => {
      const license = licenseById(item.license);
      return {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: dollarsToCents(item.price),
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
      const masteringCents = dollarsToCents(priceSheet.mastering);
      lineItems.push({
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: masteringCents,
          product_data: {
            name: "Instant AI Mastering",
            description: "Optional loudness pass on leased files",
            metadata: {
              beatId: "mastering",
              license: "addon",
            },
          },
        },
      });
    }

    let resolvedPromotionId =
      promotionCodeId.startsWith("stub_") || promotionCodeId.startsWith("newsletter_")
        ? ""
        : promotionCodeId;

    if (promoCode) {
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

    if (!resolvedPromotionId && promoCode) {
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

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: lineItems,
      success_url: successUrl,
      cancel_url: cancelUrl,
      customer_email: customerEmail,
      client_reference_id: user?.id || undefined,
      ...(resolvedPromotionId
        ? { discounts: [{ promotion_code: resolvedPromotionId }] }
        : { allow_promotion_codes: true }),
      metadata: {
        kind: "cart",
        userId: user?.id ?? "",
        email: truncateStripeMeta(customerEmail || "", 120),
        legalName: truncateStripeMeta(legalName || "", 120),
        dob: truncateStripeMeta(dob || "", 20),
        mastering: mastering ? "1" : "0",
        promoCode: truncateStripeMeta(promoCode || "", 40),
        items: itemsMeta,
      },
    });

    if (!session.url) {
      console.error("[stripe:cart] session missing url", {
        userId: user?.id ?? null,
        sessionId: session.id,
      });
      return Response.json({ ok: false, error: "Stripe did not return a checkout URL." }, { status: 502 });
    }

    console.info("[stripe:cart] session created", {
      userId: user?.id ?? null,
      email: customerEmail ?? null,
      itemCount: pricedItems.length,
      mastering,
      sessionId: session.id,
    });

    return Response.json({ ok: true, stubbed: false, url: session.url, sessionId: session.id });
  } catch (err) {
    const mapped = mapStripeError(err, "cart.session");
    return Response.json({ ok: false, error: mapped.error }, { status: mapped.status });
  }
}
