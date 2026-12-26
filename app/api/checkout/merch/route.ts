import { merchSaleActive, mapMerchRow } from "@/lib/merch";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getStripe, isStripeConfigured, mapStripeError, truncateStripeMeta } from "@/lib/stripe";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "checkout-merch", 12, 10 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as {
    itemId?: unknown;
    selectedOption?: unknown;
    quantity?: unknown;
    email?: unknown;
  } | null;

  const itemId = String(body?.itemId ?? "").trim();
  const selectedOption = String(body?.selectedOption ?? "").trim();
  const quantity = Math.max(1, Math.min(10, Number.parseInt(String(body?.quantity ?? "1"), 10) || 1));
  const email = String(body?.email ?? "").trim().toLowerCase();
  if (!itemId) return Response.json({ ok: false, error: "Choose a merch item." }, { status: 400 });

  const admin = createServiceRoleClient();
  const client = admin ?? (await createClientOrNull());
  if (!client) return Response.json({ ok: false, error: "Merch catalog unavailable." }, { status: 503 });

  const { data, error } = await client
    .from("merch_items")
    .select("id,title,description,price_cents,sale_price_cents,on_sale,image_url,sizes,active,sort_order")
    .eq("id", itemId)
    .eq("active", true)
    .maybeSingle();
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  if (!data) return Response.json({ ok: false, error: "That merch item is not available." }, { status: 404 });

  const item = mapMerchRow(data as Record<string, unknown>);
  if (item.sizes.length > 0 && selectedOption && !item.sizes.includes(selectedOption)) {
    return Response.json({ ok: false, error: "Choose an available size." }, { status: 400 });
  }
  if (item.sizes.length > 0 && !selectedOption) {
    return Response.json({ ok: false, error: "Choose a size." }, { status: 400 });
  }

  const unitCents =
    merchSaleActive(item) && item.sale_price_cents != null ? item.sale_price_cents : item.price_cents;
  if (unitCents <= 0) {
    return Response.json({ ok: false, error: "This merch item is not priced for checkout." }, { status: 400 });
  }

  const siteUrl = getConfiguredSiteUrl();
  const successUrl = `${siteUrl}/merch?checkout=success`;
  const cancelUrl = `${siteUrl}/merch?checkout=cancel`;

  if (!isStripeConfigured()) {
    return Response.json({
      ok: true,
      stubbed: true,
      url: successUrl,
      message: "Stripe secret key missing — stubbed merch checkout.",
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
      shipping_address_collection: { allowed_countries: ["US"] },
      line_items: [
        {
          quantity,
          price_data: {
            currency: "usd",
            unit_amount: unitCents,
            product_data: {
              name: truncateStripeMeta(
                selectedOption ? `${item.title} · ${selectedOption}` : item.title,
                120,
              ),
            },
          },
        },
      ],
      metadata: {
        kind: "merch",
        merchItemId: item.id,
        selectedOption: truncateStripeMeta(selectedOption, 40),
        quantity: String(quantity),
        email: truncateStripeMeta(email, 120),
      },
    });
    if (!session.url) {
      return Response.json({ ok: false, error: "Stripe did not return a checkout URL." }, { status: 502 });
    }
    return Response.json({ ok: true, url: session.url, sessionId: session.id });
  } catch (err) {
    const mapped = mapStripeError(err, "merch.session");
    return Response.json({ ok: false, error: mapped.error }, { status: mapped.status });
  }
}
