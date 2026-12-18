import { licenseById } from "@/lib/catalog";
import { dollarsToCents, getSiteUrl, getStripe, isStripeConfigured } from "@/lib/stripe";
import { createClientOrNull } from "@/utils/supabase/server";

type CartLine = {
  beatId: string;
  title: string;
  license: "basic" | "premium" | "exclusive";
  price: number;
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    items?: CartLine[];
    mastering?: boolean;
    email?: string;
  } | null;

  const items = Array.isArray(body?.items) ? body.items : [];
  const mastering = Boolean(body?.mastering);
  if (items.length === 0) {
    return Response.json({ ok: false, error: "Cart is empty." }, { status: 400 });
  }

  for (const item of items) {
    if (!item?.beatId || !item?.title || !item?.license || typeof item.price !== "number") {
      return Response.json({ ok: false, error: "Cart items are invalid." }, { status: 400 });
    }
  }

  const siteUrl = getSiteUrl(request);
  const successUrl = `${siteUrl}/studio?tab=orders&checkout=success`;
  const cancelUrl = `${siteUrl}/?checkout=cancel`;

  const supabase = await createClientOrNull();
  const {
    data: { user },
  } = supabase ? await supabase.auth.getUser() : { data: { user: null } };

  const customerEmail =
    (typeof body?.email === "string" && body.email.trim()) || user?.email || undefined;

  if (!isStripeConfigured()) {
    console.info("[stripe:stub] checkout payment", {
      items: items.map((item) => `${item.title}:${item.license}`),
      mastering,
      userId: user?.id ?? null,
    });
    return Response.json({
      ok: true,
      stubbed: true,
      url: successUrl,
      message: "Stripe secret key missing — stubbed local checkout.",
    });
  }

  const stripe = getStripe();
  if (!stripe) {
    return Response.json({ ok: false, error: "Stripe is not available." }, { status: 500 });
  }

  const lineItems = items.map((item) => {
    const license = licenseById(item.license);
    return {
      quantity: 1,
      price_data: {
        currency: "usd",
        unit_amount: dollarsToCents(item.price),
        product_data: {
          name: `${item.title} · ${license.name}`,
          description: license.detail,
          metadata: {
            beatId: item.beatId,
            license: item.license,
          },
        },
      },
    };
  });

  if (mastering) {
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: "usd",
        unit_amount: 500,
        product_data: {
          name: "Instant AI Mastering",
          description: "Optional loudness pass on leased files",
          metadata: {
            beatId: "mastering",
            license: "basic",
          },
        },
      },
    });
  }

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: lineItems,
    success_url: successUrl,
    cancel_url: cancelUrl,
    customer_email: customerEmail,
    metadata: {
      kind: "cart",
      userId: user?.id ?? "",
      mastering: mastering ? "1" : "0",
      items: JSON.stringify(
        items.map((item) => ({
          beatId: item.beatId,
          title: item.title,
          license: item.license,
          price: item.price,
        })),
      ),
    },
  });

  if (!session.url) {
    return Response.json({ ok: false, error: "Stripe did not return a checkout URL." }, { status: 502 });
  }

  return Response.json({ ok: true, stubbed: false, url: session.url, sessionId: session.id });
}
