import { enforceRateLimit } from "@/lib/rate-limit";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import {
  getMembershipPriceId,
  getStripe,
  isStripeConfigured,
  mapStripeError,
} from "@/lib/stripe";
import { createClientOrNull } from "@/utils/supabase/server";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "membership-checkout", 10, 10 * 60 * 1000);
  if (limited) return limited;

  try {
    const body = (await request.json().catch(() => null)) as { tier?: unknown } | null;
    const tier = body?.tier === "vip" ? "vip" : body?.tier === "insider" ? "insider" : null;
    if (!tier) {
      return Response.json({ ok: false, error: "Pick Insider or VIP." }, { status: 400 });
    }

    const siteUrl = getConfiguredSiteUrl();
    const successUrl = `${siteUrl}/studio?tab=account&checkout=success&tier=${tier}`;
    const cancelUrl = `${siteUrl}/members?checkout=cancel`;

    const supabase = await createClientOrNull();
    const {
      data: { user },
    } = supabase ? await supabase.auth.getUser() : { data: { user: null } };

    if (!user) {
      return Response.json(
        { ok: false, error: "Sign in before starting a membership checkout." },
        { status: 401 },
      );
    }

    const email = user.email?.trim().toLowerCase() || "";
    if (!email) {
      return Response.json(
        { ok: false, error: "Your account needs an email before membership checkout." },
        { status: 400 },
      );
    }

    if (!isStripeConfigured()) {
      console.info("[stripe:stub] membership checkout", { tier, userId: user.id, email });
      return Response.json({
        ok: true,
        stubbed: true,
        url: successUrl,
        message: "Stripe secret key missing — stubbed membership checkout.",
      });
    }

    const priceId = getMembershipPriceId(tier);
    if (!priceId || !priceId.startsWith("price_")) {
      const envName = tier === "vip" ? "STRIPE_VIP_PRICE_ID" : "STRIPE_INSIDER_PRICE_ID";
      console.error(`[stripe:membership] missing/invalid ${envName}`, { tier, priceId: priceId || null });
      return Response.json(
        {
          ok: false,
          error: "Membership pricing is not configured yet. Contact the studio.",
        },
        { status: 503 },
      );
    }

    const stripe = getStripe();
    if (!stripe) {
      return Response.json({ ok: false, error: "Stripe is not available." }, { status: 500 });
    }

    // Validate price exists / is active before creating the session (surfaces bad IDs cleanly).
    try {
      const price = await stripe.prices.retrieve(priceId);
      if (!price.active) {
        console.error("[stripe:membership] price inactive", { tier, priceId });
        return Response.json(
          { ok: false, error: "That membership plan is unavailable right now." },
          { status: 400 },
        );
      }
      if (price.type !== "recurring") {
        console.error("[stripe:membership] price is not recurring", { tier, priceId, type: price.type });
        return Response.json(
          { ok: false, error: "Membership pricing is misconfigured. Contact the studio." },
          { status: 503 },
        );
      }
    } catch (err) {
      const mapped = mapStripeError(err, "membership.price");
      return Response.json({ ok: false, error: mapped.error }, { status: mapped.status });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      customer_email: email,
      client_reference_id: user.id,
      metadata: {
        kind: "membership",
        userId: user.id,
        email,
        tier,
      },
      subscription_data: {
        metadata: {
          userId: user.id,
          email,
          tier,
        },
      },
    });

    if (!session.url) {
      console.error("[stripe:membership] session missing url", { tier, userId: user.id, sessionId: session.id });
      return Response.json({ ok: false, error: "Stripe did not return a checkout URL." }, { status: 502 });
    }

    console.info("[stripe:membership] session created", {
      tier,
      userId: user.id,
      email,
      sessionId: session.id,
    });

    return Response.json({ ok: true, stubbed: false, url: session.url, sessionId: session.id });
  } catch (err) {
    const mapped = mapStripeError(err, "membership.session");
    return Response.json({ ok: false, error: mapped.error }, { status: mapped.status });
  }
}
