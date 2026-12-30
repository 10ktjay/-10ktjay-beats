import { INSTANT_MASTER_COMPLEMENT_COPY } from "@/lib/instant-master-public";
import { addonPrice } from "@/lib/studio/config";
import { loadStudioConfig } from "@/lib/studio/server-config";
import { getInstantMasterJob, updateInstantMasterJob } from "@/lib/instant-master-jobs";
import { isEmail } from "@/lib/format";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import {
  dollarsToCents,
  getStripe,
  isStripeConfigured,
  mapStripeError,
  truncateStripeMeta,
} from "@/lib/stripe";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "master-checkout", 10, 10 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as {
    jobId?: unknown;
    email?: unknown;
    company?: unknown;
  } | null;
  if (typeof body?.company === "string" && body.company.trim()) {
    return Response.json({ ok: false, error: "Could not start checkout." }, { status: 400 });
  }

  const jobId = typeof body?.jobId === "string" ? body.jobId.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!jobId) return Response.json({ ok: false, error: "Upload a mix before checkout." }, { status: 400 });
  if (!isEmail(email)) return Response.json({ ok: false, error: "Enter a valid email for the download link." }, { status: 400 });

  const job = await getInstantMasterJob(jobId);
  if (!job) return Response.json({ ok: false, error: "Mastering job not found." }, { status: 404 });
  if (job.status === "ready") {
    return Response.json({ ok: true, ready: true, jobId: job.id, url: `${getConfiguredSiteUrl()}/book?masterJob=${job.id}` });
  }

  const offer = (await loadStudioConfig()).addons["ai-master"];
  if (!offer.visible) return Response.json({ ok: false, error: "Instant AI Master is unavailable right now." }, { status: 409 });
  const priceCents = Math.max(100, dollarsToCents(addonPrice(offer)));

  const siteUrl = getConfiguredSiteUrl();
  const successUrl = `${siteUrl}/book?masterJob=${encodeURIComponent(job.id)}&checkout=success`;
  const cancelUrl = `${siteUrl}/book?masterJob=${encodeURIComponent(job.id)}&checkout=cancel`;

  await updateInstantMasterJob(job.id, {
    status: "awaiting_payment",
    email,
    kind: job.kind === "addon" ? "addon" : "paid",
  });

  if (!isStripeConfigured()) {
    await updateInstantMasterJob(job.id, { status: "paid", paid_at: new Date().toISOString(), email });
    return Response.json({
      ok: true,
      stubbed: true,
      url: successUrl,
      jobId: job.id,
      message: "Stripe secret key missing — stubbed local Instant AI Master checkout.",
    });
  }

  const stripe = getStripe();
  if (!stripe) return Response.json({ ok: false, error: "Stripe is not available." }, { status: 500 });

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: email,
      success_url: successUrl,
      cancel_url: cancelUrl,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: priceCents,
            product_data: {
              name: truncateStripeMeta(offer.title, 120),
              description:
                offer.description && offer.description !== INSTANT_MASTER_COMPLEMENT_COPY
                  ? truncateStripeMeta(offer.description, 300)
                  : "Quick automated loudness pass when you cannot wait on a studio turnaround. Complements human studio services.",
            },
          },
        },
      ],
      metadata: {
        kind: "instant_master",
        jobId: truncateStripeMeta(job.id, 40),
        email: truncateStripeMeta(email, 120),
        listPriceCents: String(dollarsToCents(offer.price ?? 0)),
        chargedCents: String(priceCents),
      },
      payment_intent_data: {
        metadata: {
          kind: "instant_master",
          jobId: truncateStripeMeta(job.id, 40),
          email: truncateStripeMeta(email, 120),
        },
      },
    });
    if (!session.url) {
      return Response.json({ ok: false, error: "Stripe did not return a checkout URL." }, { status: 502 });
    }
    await updateInstantMasterJob(job.id, { stripe_session_id: session.id, email });
    return Response.json({ ok: true, stubbed: false, url: session.url, jobId: job.id, sessionId: session.id });
  } catch (err) {
    const mapped = mapStripeError(err, "instant-master.session");
    return Response.json({ ok: false, error: mapped.error }, { status: mapped.status });
  }
}
