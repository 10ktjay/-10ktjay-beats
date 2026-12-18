import type Stripe from "stripe";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { insertActivity, insertOrder, updateProfileRow } from "@/lib/supabase/studio";

export async function POST(request: Request) {
  if (!isStripeConfigured()) {
    console.info("[stripe:stub] webhook received without STRIPE_SECRET_KEY");
    return Response.json({ ok: true, stubbed: true });
  }

  const stripe = getStripe();
  if (!stripe) {
    return Response.json({ ok: false, error: "Stripe unavailable." }, { status: 500 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();

  let event: Stripe.Event;
  try {
    if (webhookSecret) {
      if (!signature) {
        return Response.json({ ok: false, error: "Missing stripe-signature." }, { status: 400 });
      }
      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } else {
      event = JSON.parse(rawBody) as Stripe.Event;
      console.info("[stripe:webhook] STRIPE_WEBHOOK_SECRET blank — accepting unverified payload (test only)");
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid webhook payload.";
    console.error("[stripe:webhook]", message);
    return Response.json({ ok: false, error: message }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
        await onCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;
      case "invoice.paid":
        await onInvoicePaid(event.data.object as Stripe.Invoice);
        break;
      case "customer.subscription.deleted":
        await onSubscriptionDeleted(event.data.object as Stripe.Subscription);
        break;
      default:
        break;
    }
  } catch (err) {
    console.error("[stripe:webhook:handler]", err instanceof Error ? err.message : err);
    return Response.json({ ok: false, error: "Webhook handler failed." }, { status: 500 });
  }

  return Response.json({ ok: true, received: true, type: event.type });
}

async function onCheckoutCompleted(session: Stripe.Checkout.Session) {
  const admin = createAdminClient();
  if (!admin) {
    console.info("[stripe:webhook] Supabase not configured — skipped persistence");
    return;
  }

  const kind = session.metadata?.kind ?? "";
  const userId = session.metadata?.userId || session.client_reference_id || "";

  if (kind === "cart" && userId) {
    const rawItems = session.metadata?.items ?? "[]";
    let items: Array<{ beatId?: string; title?: string; license?: string; price?: number }> = [];
    try {
      items = JSON.parse(rawItems) as typeof items;
    } catch {
      items = [];
    }
    const labels = items.map((item) =>
      item.title ? `${item.title}${item.license ? ` · ${item.license}` : ""}` : "Item",
    );
    if (session.metadata?.mastering === "1") labels.push("Instant AI Mastering");
    const total = (session.amount_total ?? 0) / 100;
    const orderNumber = `#10K-${(session.id || "ORDER").slice(-8).toUpperCase()}`;

    await insertOrder(admin, {
      userId,
      orderNumber,
      items: labels,
      totalAmount: total,
      status: "paid",
    });
    await insertActivity(admin, userId, {
      kind: "order",
      title: `Order ${orderNumber} paid`,
      detail: `${labels.join(" · ")} · $${total.toFixed(2)}`,
    }).catch(() => undefined);
    return;
  }

  if (kind === "membership" && userId) {
    const tier = session.metadata?.tier === "vip" ? "vip" : "insider";
    await updateProfileRow(admin, userId, { membership_tier: tier });
    await insertActivity(admin, userId, {
      kind: "account",
      title: "Membership activated",
      detail: `Tier set to ${tier} via Stripe Checkout`,
    }).catch(() => undefined);
  }
}

function subscriptionIdFromInvoice(invoice: Stripe.Invoice): string | null {
  const details = invoice.parent?.subscription_details?.subscription;
  if (typeof details === "string") return details;
  if (details && typeof details === "object" && "id" in details) return details.id;
  return null;
}

async function onInvoicePaid(invoice: Stripe.Invoice) {
  const admin = createAdminClient();
  if (!admin) return;

  const subscriptionId = subscriptionIdFromInvoice(invoice);
  if (!subscriptionId) return;

  const stripe = getStripe();
  if (!stripe) return;
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const userId = subscription.metadata?.userId;
  const tier = subscription.metadata?.tier === "vip" ? "vip" : subscription.metadata?.tier === "insider" ? "insider" : null;
  if (!userId || !tier) return;

  await updateProfileRow(admin, userId, { membership_tier: tier });
  await insertActivity(admin, userId, {
    kind: "account",
    title: "Membership invoice paid",
    detail: `${tier} subscription renewed`,
  }).catch(() => undefined);
}

async function onSubscriptionDeleted(subscription: Stripe.Subscription) {
  const admin = createAdminClient();
  if (!admin) return;
  const userId = subscription.metadata?.userId;
  if (!userId) return;

  await updateProfileRow(admin, userId, { membership_tier: "free" });
  await insertActivity(admin, userId, {
    kind: "account",
    title: "Membership ended",
    detail: "Subscription deleted — tier set to Free",
  }).catch(() => undefined);
}
