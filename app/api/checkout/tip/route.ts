import { DEFAULT_SITE_SETTINGS } from "@/lib/site-cms";
import {
  parseTipAmountDollars,
  tipDonorDisplayName,
  tipMessageOrNull,
  type TipSource,
} from "@/lib/tip-jar";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import {
  dollarsToCents,
  getStripe,
  isStripeConfigured,
  mapStripeError,
  truncateStripeMeta,
} from "@/lib/stripe";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

const SOURCES = new Set<TipSource>([
  "modal",
  "nav",
  "footer",
  "react",
  "contact",
  "cart",
  "book",
  "beats",
  "vault",
]);

async function loadTipJarEnabled(): Promise<{ enabled: boolean; minCustom: number }> {
  try {
    const { loadSettings } = await import("@/lib/owner-cms-server");
    const admin = createServiceRoleClient() ?? createAdminClient();
    if (!admin) {
      return {
        enabled: DEFAULT_SITE_SETTINGS.tip_jar.enabled,
        minCustom: DEFAULT_SITE_SETTINGS.tip_jar.min_custom,
      };
    }
    const settings = await loadSettings(admin);
    return {
      enabled: settings.tip_jar?.enabled !== false,
      minCustom: settings.tip_jar?.min_custom ?? 1,
    };
  } catch {
    return {
      enabled: DEFAULT_SITE_SETTINGS.tip_jar.enabled,
      minCustom: DEFAULT_SITE_SETTINGS.tip_jar.min_custom,
    };
  }
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "tip", 10, 10 * 60 * 1000);
  if (limited) return limited;

  try {
    const body = (await request.json().catch(() => null)) as {
      amount?: unknown;
      name?: unknown;
      message?: unknown;
      shoutout?: unknown;
      email?: unknown;
      source?: unknown;
    } | null;

    const tipConfig = await loadTipJarEnabled();
    if (!tipConfig.enabled) {
      return Response.json({ ok: false, error: "Tip jar is currently disabled." }, { status: 403 });
    }

    const amount = parseTipAmountDollars(body?.amount, tipConfig.minCustom);
    if (amount == null) {
      return Response.json(
        { ok: false, error: `Enter a tip of at least $${tipConfig.minCustom} (custom amounts are not rounded).` },
        { status: 400 },
      );
    }

    const donorName = tipDonorDisplayName(typeof body?.name === "string" ? body.name : "");
    const message = tipMessageOrNull(typeof body?.message === "string" ? body.message : "");
    const shoutout = body?.shoutout === true;
    const sourceRaw = typeof body?.source === "string" ? body.source.trim() : "modal";
    const source: TipSource = SOURCES.has(sourceRaw as TipSource) ? (sourceRaw as TipSource) : "modal";

    const supabase = await createClientOrNull();
    const {
      data: { user },
    } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
    const email =
      (typeof body?.email === "string" && body.email.trim()) || user?.email || undefined;

    const siteUrl = getConfiguredSiteUrl();
    const successUrl = `${siteUrl}/contact?tip=success`;
    const cancelUrl = `${siteUrl}/contact?tip=cancel`;
    const amountCents = dollarsToCents(amount);

    const admin = createServiceRoleClient() ?? createAdminClient();
    let donationId: string | null = null;
    if (admin) {
      const { data, error } = await admin
        .from("donations")
        .insert({
          amount_cents: amountCents,
          donor_name: donorName,
          message,
          shoutout_public: shoutout,
          shoutout_hidden: false,
          status: "pending",
          email: email || null,
          user_id: user?.id || null,
          source,
        })
        .select("id")
        .single();
      if (error) {
        console.error("[tip:insert]", error.message);
        return Response.json({ ok: false, error: "Could not start tip checkout." }, { status: 500 });
      }
      donationId = data?.id ?? null;
    }

    if (!isStripeConfigured()) {
      if (admin && donationId) {
        await admin
          .from("donations")
          .update({ status: "paid", updated_at: new Date().toISOString() })
          .eq("id", donationId);
      }
      console.info("[stripe:stub] tip checkout", {
        amount,
        donorName,
        shoutout,
        source,
        donationId,
      });
      return Response.json({
        ok: true,
        stubbed: true,
        url: `${successUrl}&stub=1`,
        message: "Stripe stubbed — tip recorded locally.",
      });
    }

    const stripe = getStripe();
    if (!stripe) {
      return Response.json({ ok: false, error: "Stripe is not available." }, { status: 500 });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: Math.max(100, amountCents),
            product_data: {
              name: truncateStripeMeta(`Tip · $${amount.toFixed(2)}`, 120),
              description: truncateStripeMeta(
                shoutout
                  ? `Public shoutout from ${donorName}${message ? `: ${message}` : ""}`
                  : `Tip from ${donorName}`,
                200,
              ),
            },
          },
        },
      ],
      success_url: successUrl,
      cancel_url: cancelUrl,
      customer_email: email,
      client_reference_id: user?.id || donationId || undefined,
      metadata: {
        kind: "tip",
        donationId: truncateStripeMeta(donationId || "", 40),
        amountCents: String(amountCents),
        donorName: truncateStripeMeta(donorName, 80),
        message: truncateStripeMeta(message || "", 200),
        shoutout: shoutout ? "1" : "0",
        source: truncateStripeMeta(source, 40),
        userId: truncateStripeMeta(user?.id || "", 40),
        email: truncateStripeMeta(email || "", 120),
      },
    });

    if (!session.url) {
      return Response.json({ ok: false, error: "Stripe did not return a checkout URL." }, { status: 502 });
    }

    if (admin && donationId) {
      await admin
        .from("donations")
        .update({
          stripe_session_id: session.id,
          updated_at: new Date().toISOString(),
        })
        .eq("id", donationId);
    }

    return Response.json({ ok: true, stubbed: false, url: session.url, sessionId: session.id });
  } catch (err) {
    const mapped = mapStripeError(err, "tip.session");
    return Response.json({ ok: false, error: mapped.error }, { status: mapped.status });
  }
}
