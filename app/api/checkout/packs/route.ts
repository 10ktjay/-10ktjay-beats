import { isEmail } from "@/lib/format";
import { resolveCatalogItemPrice } from "@/lib/pricing";
import { lookupValidNewsletterPromo } from "@/lib/newsletter-promo";
import { applyPromoToUnitPrice, normalizePromoCode } from "@/lib/promo";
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
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import { isPubliclyUnavailable } from "@/lib/visibility";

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

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "checkout-packs", 12, 10 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as {
    packIds?: unknown;
    email?: unknown;
    promoCode?: unknown;
  } | null;
  const packIds = Array.isArray(body?.packIds)
    ? body.packIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0).slice(0, 20)
    : [];
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const promoCode = normalizePromoCode(typeof body?.promoCode === "string" ? body.promoCode : "");

  if (packIds.length === 0) {
    return Response.json({ ok: false, error: "Select at least one pack." }, { status: 400 });
  }
  if (email && !isEmail(email)) {
    return Response.json({ ok: false, error: "Enter a valid email." }, { status: 400 });
  }

  const admin = createServiceRoleClient() ?? createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Catalog unavailable." }, { status: 503 });

  const settings = await loadCheckoutSettings();
  const { data, error } = await admin
    .from("uploads")
    .select("id,kind,title,metadata,status,is_hidden,hidden_at,deleted_at")
    .in("id", packIds)
    .eq("status", "published");
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  const rows = (data ?? []).filter((row) => !isPubliclyUnavailable(row) && (row.kind === "pack" || row.kind === "vault"));
  if (rows.length === 0) {
    return Response.json({ ok: false, error: "Those packs are not available." }, { status: 400 });
  }

  const priced = rows.map((row) => {
    const meta = row.metadata && typeof row.metadata === "object" ? (row.metadata as Record<string, unknown>) : {};
    const price = Number(meta.price ?? meta.price_basic ?? 0);
    const salePrice = Number(meta.sale_price);
    const resolved = resolveCatalogItemPrice(
      {
        id: row.id,
        price: Number.isFinite(price) ? price : 0,
        salePrice: Number.isFinite(salePrice) ? salePrice : null,
      },
      row.kind === "vault" ? "vault" : "packs",
      settings,
    );
    return { id: row.id, title: String(row.title || "Pack"), price: resolved.amount, kind: row.kind };
  }).filter((row) => row.price > 0);

  if (priced.length === 0) {
    return Response.json({ ok: false, error: "Selected packs are free or unpriced. Use the free download flow." }, { status: 400 });
  }

  if (promoCode) {
    const newsletter = await lookupValidNewsletterPromo(promoCode);
    if (newsletter) {
      for (const item of priced) item.price = applyPromoToUnitPrice(item.price, newsletter);
    }
  }

  const siteUrl = getConfiguredSiteUrl();
  const successUrl = `${siteUrl}/?packs=success`;
  const cancelUrl = `${siteUrl}/?packs=cancel`;

  if (!isStripeConfigured()) {
    return Response.json({
      ok: true,
      stubbed: true,
      url: successUrl,
      message: "Stripe secret key missing — stubbed pack checkout.",
    });
  }

  const stripe = getStripe();
  if (!stripe) return Response.json({ ok: false, error: "Stripe is not available." }, { status: 500 });

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: email || undefined,
      success_url: successUrl,
      cancel_url: cancelUrl,
      line_items: priced.map((item) => ({
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: Math.max(1, dollarsToCents(item.price)),
          product_data: { name: truncateStripeMeta(item.title, 120) },
        },
      })),
      metadata: {
        kind: "packs",
        email: truncateStripeMeta(email, 120),
        promoCode: truncateStripeMeta(promoCode, 40),
        packIds: truncateStripeMeta(priced.map((item) => item.id).join(","), 480),
      },
    });
    if (!session.url) return Response.json({ ok: false, error: "Stripe did not return a checkout URL." }, { status: 502 });
    return Response.json({ ok: true, url: session.url, sessionId: session.id });
  } catch (err) {
    const mapped = mapStripeError(err, "packs.session");
    return Response.json({ ok: false, error: mapped.error }, { status: mapped.status });
  }
}
