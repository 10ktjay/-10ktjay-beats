import type Stripe from "stripe";
import { BRAND_NAME } from "@/lib/brand";
import { BEATS, licenseById, packageById } from "@/lib/catalog";
import {
  formatOwnerBlock,
  moneyFromCents,
  sendOwnerCopy,
} from "@/lib/owner-notify";
import { sendEmail } from "@/lib/resend";
import { sendBuyerCheckoutEmail } from "@/lib/buyer-checkout-email";
import { buildPurchaseOrderEmail } from "@/lib/purchase-email";
import { buildSplitSheet, splitSheetPlainText } from "@/lib/rights";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import { sendOwnerAlert } from "@/lib/owner-alerts";
import { markNewsletterPromoUsed } from "@/lib/newsletter-promo";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { incrementStudioPromoUses, releaseStudioPromoUse } from "@/lib/studio-promo";
import { extractR2Key, getSignedR2Url, R2_SIGNED_DOWNLOAD_TTL_SECONDS } from "@/lib/r2";
import { bookingNotifyFromPackage, sendBookingOwnerEmail } from "@/lib/booking-emails";
import { resolveBookingDownloadUrl } from "@/lib/booking-download";
import { fulfillPaidInstantMaster } from "@/lib/instant-master-jobs";
import { INSTANT_MASTER_PRICE_USD } from "@/lib/instant-master-public";
import { recordPaidMerchOrder } from "@/lib/merch/orders";
import { createAdminClient } from "@/lib/supabase/admin";
import { insertActivity, insertOrder, updateProfileRow } from "@/lib/supabase/studio";
import type { LicenseId } from "@/lib/types";
import type { OrderRecord } from "@/lib/account-data";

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
  const isProduction = process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production";

  // Production must verify signatures — blank secret is local/test only.
  if (!webhookSecret) {
    if (isProduction) {
      console.error("[stripe:webhook] STRIPE_WEBHOOK_SECRET missing in production");
      return Response.json(
        { ok: false, error: "Webhook secret is not configured." },
        { status: 503 },
      );
    }
  }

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

  const admin = createAdminClient();
  let recordedEvent = false;
  if (admin) {
    const { error } = await admin.from("stripe_events").insert({ id: event.id, type: event.type });
    if (error && /duplicate|unique/i.test(error.message)) {
      return Response.json({ ok: true, duplicate: true });
    }
    if (!error) recordedEvent = true;
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await onCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;
      case "payment_intent.succeeded":
        await onPaymentIntentSucceeded(event.data.object as Stripe.PaymentIntent);
        break;
      case "checkout.session.expired":
      case "checkout.session.async_payment_failed":
        await onCheckoutAbandoned(event.data.object as Stripe.Checkout.Session);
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
    if (recordedEvent && admin) {
      await admin.from("stripe_events").delete().eq("id", event.id);
    }
    const message = err instanceof Error ? err.message : "Webhook handler failed.";
    console.error("[stripe:webhook:handler]", message);
    await sendOwnerAlert({
      kind: "stripe_webhook_failed",
      subject: "Stripe webhook failed",
      text: `Event ${event.type} (${event.id}) failed before it could be fulfilled.\n\n${message}`,
    });
    return Response.json({ ok: false, error: "Webhook handler failed." }, { status: 500 });
  }

  return Response.json({ ok: true, received: true, type: event.type });
}

type CartItem = {
  beatId: string;
  title: string;
  license: string;
  price: number;
};

function parseCartItems(raw: string): CartItem[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) => {
      const record = row as Record<string, unknown>;
      const beatId = String(record.beatId ?? record.b ?? "");
      const license = String(record.license ?? record.l ?? "");
      const price = Number(record.price ?? record.p ?? 0);
      const titleFromMeta = typeof record.title === "string" ? record.title : "";
      const beat = BEATS.find((item) => item.id === beatId);
      const title = titleFromMeta || beat?.title || beatId || "Item";
      return { beatId, title, license, price: Number.isFinite(price) ? price : 0 };
    });
  } catch {
    return [];
  }
}

function labelForItem(item: CartItem) {
  let licenseName = item.license;
  try {
    if (item.license === "basic" || item.license === "premium" || item.license === "exclusive") {
      licenseName = licenseById(item.license).name;
    }
  } catch {
    /* keep raw */
  }
  return `${item.title}${licenseName ? ` · ${licenseName}` : ""}`;
}

async function receiptUrlForSession(session: Stripe.Checkout.Session): Promise<string | null> {
  if (session.url && session.status !== "complete") return session.url;
  const stripe = getStripe();
  if (!stripe) return null;

  try {
    if (typeof session.invoice === "string") {
      const invoice = await stripe.invoices.retrieve(session.invoice);
      return invoice.hosted_invoice_url || invoice.invoice_pdf || null;
    }
    if (session.invoice && typeof session.invoice === "object") {
      const invoice = session.invoice;
      return invoice.hosted_invoice_url || invoice.invoice_pdf || null;
    }
    const piId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
    if (piId) {
      const pi = await stripe.paymentIntents.retrieve(piId, { expand: ["latest_charge"] });
      const charge = pi.latest_charge;
      if (charge && typeof charge === "object" && "receipt_url" in charge) {
        return (charge.receipt_url as string | null) ?? null;
      }
    }
  } catch (err) {
    console.info("[stripe:webhook] receipt lookup skipped", err instanceof Error ? err.message : err);
  }
  return null;
}

function buildLicenseDocuments(orderNumber: string, orderDate: string, items: CartItem[], artistName: string) {
  const docs: string[] = [];
  for (const item of items) {
    if (!item.license || item.license === "addon") continue;
    const licenseId = (["basic", "premium", "exclusive"].includes(item.license)
      ? item.license
      : "premium") as LicenseId;
    const order: OrderRecord = {
      id: orderNumber,
      date: orderDate,
      itemCount: 1,
      total: item.price,
      items: [labelForItem(item)],
      lines: [
        {
          beatId: item.beatId,
          title: item.title,
          licenseId,
          publishedAt: BEATS.find((beat) => beat.id === item.beatId)?.publishedAt,
        },
      ],
    };
    const sheet = buildSplitSheet({
      order,
      artistName,
      licenseId,
      title: item.title,
      publishedAt: BEATS.find((beat) => beat.id === item.beatId)?.publishedAt,
    });
    docs.push(splitSheetPlainText(sheet));
    docs.push("---");
  }
  return docs.join("\n");
}

function isPaidSession(session: Stripe.Checkout.Session) {
  return session.payment_status === "paid";
}

async function onCheckoutAbandoned(session: Stripe.Checkout.Session) {
  const studioPromoId = session.metadata?.studioPromoId || "";
  if (session.metadata?.studioPromoReserved === "1" && studioPromoId) {
    await releaseStudioPromoUse(studioPromoId).catch((err) =>
      console.error("[studio-promo] release", err instanceof Error ? err.message : err),
    );
  }
}

async function onCheckoutCompleted(session: Stripe.Checkout.Session) {
  if (!isPaidSession(session)) {
    console.info("[stripe:webhook] skip unpaid session", session.id, session.payment_status);
    return;
  }

  const admin = createAdminClient();
  const kind = session.metadata?.kind ?? "";
  const userId = session.metadata?.userId || session.client_reference_id || "";
  const buyerEmail =
    session.metadata?.email ||
    session.customer_email ||
    session.customer_details?.email ||
    "";
  const legalName =
    session.metadata?.legalName ||
    session.customer_details?.name ||
    "";
  const dob = session.metadata?.dob || "";
  const receiptUrl = await receiptUrlForSession(session);
  const paid = moneyFromCents(session.amount_total);

  if (kind === "instant_master") {
    const jobId = session.metadata?.jobId || "";
    const paymentIntent =
      typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || "";
    await fulfillPaidInstantMaster({
      jobId,
      sessionId: session.id,
      paymentIntent,
      email: buyerEmail,
    });
    if (buyerEmail) {
      const siteUrl = getConfiguredSiteUrl();
      await sendBuyerCheckoutEmail({
        to: buyerEmail,
        subject: `Instant AI Master payment received · ${BRAND_NAME}`,
        lines: [
          "Thanks — your Instant AI Master payment was received.",
          "",
          `Amount paid: ${paid}`,
          receiptUrl ? `Stripe receipt: ${receiptUrl}` : null,
          jobId ? `A/B preview: ${siteUrl}/book?masterJob=${encodeURIComponent(jobId)}` : `${siteUrl}/book?tab=ai-master`,
          "",
          "We will email the download link when the automated master is ready. Instant AI Master is a loudness pass that complements human studio mixing and mastering.",
        ],
        idempotencyKey: `instant-master-paid-${session.id}`,
        logLabel: "buyer-email:instant-master",
      });
    }
    return;
  }

  if (kind === "merch") {
    await recordPaidMerchOrder(session);
    if (buyerEmail) {
      await sendBuyerCheckoutEmail({
        to: buyerEmail,
        subject: `Merch order confirmed · ${BRAND_NAME}`,
        lines: [
          "Thanks for the merch order.",
          "",
          `Amount paid: ${paid}`,
          receiptUrl ? `Stripe receipt: ${receiptUrl}` : null,
          session.metadata?.quantity ? `Quantity: ${session.metadata.quantity}` : null,
          session.metadata?.selectedOption ? `Option: ${session.metadata.selectedOption}` : null,
        ],
        idempotencyKey: `merch-buyer-${session.id}`,
        logLabel: "buyer-email:merch",
      });
    }
    return;
  }

  if (kind === "cart") {
    const items = parseCartItems(session.metadata?.items ?? "[]");
    const labels = items.map(labelForItem);
    if (session.metadata?.mastering === "1") {
      labels.push(`Instant AI Mastering · $${INSTANT_MASTER_PRICE_USD.toFixed(2)}`);
    }
    if (session.metadata?.mastering === "1" && session.metadata?.masterJobId) {
      const paymentIntent =
        typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || "";
      await fulfillPaidInstantMaster({
        jobId: session.metadata.masterJobId,
        sessionId: session.id,
        paymentIntent,
        email: buyerEmail,
      });
    }
    const total = (session.amount_total ?? 0) / 100;
    const orderNumber = `#10K-${(session.id || "ORDER").slice(-8).toUpperCase()}`;
    const orderDate = new Date().toISOString().slice(0, 10);
    const promoCode = session.metadata?.promoCode || "";
    const artistName = legalName || buyerEmail.split("@")[0] || "Licensee";
    const siteUrl = getConfiguredSiteUrl();

    let orderCreated = false;
    if (admin && userId) {
      const inserted = await insertOrder(admin, {
        userId,
        orderNumber,
        items: labels,
        totalAmount: total,
        status: "paid",
      });
      orderCreated = inserted.created;
      if (inserted.created) {
        await sendOwnerAlert({
          kind: "order",
          subject: `New order ${orderNumber}`,
          text: `Order ${orderNumber} paid $${total.toFixed(2)}.\nBuyer: ${buyerEmail || "—"}\nItems: ${labels.join(", ") || "—"}`,
        });
        await insertActivity(admin, userId, {
          kind: "order",
          title: `Order ${orderNumber} paid`,
          detail: `${labels.join(" · ")} · $${total.toFixed(2)}`,
        }).catch(() => undefined);
      }
    } else if (!admin) {
      console.info("[stripe:webhook] Supabase not configured — skipped cart persistence");
    }

    // Newsletter mark-used is idempotent; studio uses_count only bumps on first order insert.
    if (promoCode) {
      await markNewsletterPromoUsed(promoCode).catch((err) =>
        console.error("[newsletter-promo] mark used", err instanceof Error ? err.message : err),
      );
    }
    const studioPromoId = session.metadata?.studioPromoId || "";
    const alreadyReserved = session.metadata?.studioPromoReserved === "1";
    if (studioPromoId && !alreadyReserved && (orderCreated || !userId)) {
      const bumped = await incrementStudioPromoUses(studioPromoId).catch((err) => {
        console.error("[studio-promo] mark used", err instanceof Error ? err.message : err);
        return false;
      });
      if (!bumped) {
        console.error("[studio-promo] reservation failed after payment", session.id);
      }
    }

    const licenseDocs = buildLicenseDocuments(orderNumber, orderDate, items, artistName);

    await sendOwnerCopy({
      replyTo: buyerEmail || undefined,
      subject: `Order paid · ${orderNumber}`,
      text: formatOwnerBlock([
        "Beat / exclusive / bundle store order",
        "",
        `Order ID: ${orderNumber}`,
        `Stripe session: ${session.id}`,
        `Payment intent: ${typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || "—"}`,
        `Buyer full legal name: ${legalName || "— (not collected)"}`,
        `Buyer DOB: ${dob || "— (not collected)"}`,
        `Buyer email: ${buyerEmail || "—"}`,
        `User ID: ${userId || "—"}`,
        `Mastering add-on: ${session.metadata?.mastering === "1" ? `Yes ($${INSTANT_MASTER_PRICE_USD.toFixed(2)})` : "No"}`,
        `Promo code: ${promoCode || "—"}`,
        `Promo discount (session): ${moneyFromCents(session.total_details?.amount_discount ?? 0)}`,
        `Total paid: ${paid}`,
        `Currency: ${(session.currency || "usd").toUpperCase()}`,
        `Receipt / invoice URL: ${receiptUrl || "—"}`,
        "",
        "Itemized leases:",
        ...(labels.length ? labels.map((label, index) => `  ${index + 1}. ${label}${items[index] ? ` · $${items[index].price.toFixed(2)}` : ""}`) : ["  (none)"]),
        "",
        "License & split-sheet summaries (private owner copy):",
        licenseDocs || "(none)",
      ]),
    }).catch((err) => console.error("[owner-copy:cart]", err));

    // Buyer confirmation — no DOB / legal name / split sheets / R2 signed URLs (owner-only / account-gated).
    // Resend failures are logged only — never fail the Stripe webhook. Idempotent via stripe_events + Resend key.
    if (buyerEmail) {
      const purchaseEmail = buildPurchaseOrderEmail({
        orderNumber,
        paidLabel: paid,
        items: labels.map((label, index) => ({
          label,
          price: items[index]?.price,
        })),
        siteUrl,
        receiptUrl,
      });
      try {
        const result = await sendEmail({
          to: buyerEmail,
          subject: purchaseEmail.subject,
          text: purchaseEmail.text,
          html: purchaseEmail.html,
          idempotencyKey: purchaseEmail.idempotencyKey,
        });
        if (!result.ok) {
          console.error("[buyer-email:cart] Resend failed", result.error);
        } else if (result.stubbed) {
          console.info("[buyer-email:cart] Resend stubbed (missing API key)");
        }
      } catch (err) {
        console.error("[buyer-email:cart]", err instanceof Error ? err.message : err);
      }
    }

    return;
  }

  if (kind === "packs") {
    const packIds = (session.metadata?.packIds || "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    const links: string[] = [];
    if (admin && packIds.length) {
      const { data } = await admin
        .from("uploads")
        .select("id,title,metadata,r2_key")
        .in("id", packIds);
      for (const row of data ?? []) {
        const meta = row.metadata && typeof row.metadata === "object" ? (row.metadata as Record<string, unknown>) : {};
        const fileKey =
          (typeof meta.file_r2_key === "string" && meta.file_r2_key) ||
          row.r2_key ||
          extractR2Key(typeof meta.file_url === "string" ? meta.file_url : null);
        if (!fileKey) continue;
        const signed = await getSignedR2Url(fileKey, R2_SIGNED_DOWNLOAD_TTL_SECONDS);
        if (signed) links.push(`${row.title}: ${signed}`);
      }
    }
    if (buyerEmail) {
      await sendEmail({
        to: buyerEmail,
        subject: `Your pack download · ${BRAND_NAME}`,
        text: [
          "Thanks for the pack order.",
          "",
          receiptUrl ? `Stripe receipt: ${receiptUrl}` : null,
          ...(links.length ? ["Downloads (links expire in 7 days):", ...links] : ["Downloads will follow from the studio if a file was not ready."]),
          "",
          `— ${BRAND_NAME}`,
        ].join("\n"),
        idempotencyKey: `packs-${session.id}`,
      }).catch((err) => console.error("[buyer-email:packs]", err));
    }
    return;
  }

  if (kind === "booking") {
    const bookingId = session.metadata?.bookingId || "";
    const expected = Number(session.metadata?.dueTodayCents || 0);
    const paidCents = session.amount_total ?? 0;
    if (admin && bookingId && expected >= 50 && paidCents === expected) {
      const { data: booking } = await admin
        .from("bookings")
        .select(
          "id,client_name,client_email,project_title,package_id,package_name,payment_option,quoted_price_cents,due_today_cents,mix_notes,editing_notes,stems_url,reference_url,rush,status",
        )
        .eq("id", bookingId)
        .maybeSingle();
      const nextStatus = booking?.stems_url ? "Files received" : "Awaiting Stems";
      const { error } = await admin.from("bookings").update({ status: nextStatus }).eq("id", bookingId);
      if (error) console.error("[stripe:webhook] booking", error.message);

      const payment = (booking?.payment_option || session.metadata?.payment || "deposit") === "full" ? "full" : "deposit";
      const pack =
        packageById(String(booking?.package_id || "")) ??
        ({
          id: String(booking?.package_id || ""),
          category: "mix",
          name: String(booking?.package_name || session.metadata?.packageName || "Book Me package"),
          price: 0,
          days: 0,
          rush: 0,
          summary: "",
          includes: [],
        } as const);
      const returnEmail = String(booking?.client_email || session.metadata?.returnEmail || buyerEmail || "").trim();
      const projectName = String(booking?.project_title || session.metadata?.projectTitle || "Booking");
      const download = await resolveBookingDownloadUrl({
        stemsUrl: booking?.stems_url,
        externalLink: booking?.stems_url,
      });
      if (returnEmail) {
        await sendBookingOwnerEmail(
          bookingNotifyFromPackage(pack, {
            kind: payment === "full" ? "paid" : "deposit",
            projectName,
            returnEmail,
            clientName: String(booking?.client_name || ""),
            amountCents: paidCents,
            dueTodayCents: expected,
            quotedPriceCents:
              typeof booking?.quoted_price_cents === "number"
                ? booking.quoted_price_cents
                : Number(session.metadata?.quotedPriceCents || 0) || null,
            payment,
            downloadUrl: download.url,
            downloadLabel: download.label,
            externalLink: booking?.stems_url && /^https?:\/\//i.test(String(booking.stems_url)) ? String(booking.stems_url) : null,
            dueDate: session.metadata?.desiredDate || null,
            notes: String(booking?.mix_notes || booking?.editing_notes || ""),
            referenceUrl: String(booking?.reference_url || ""),
            bookingId,
            rush: Boolean(booking?.rush),
          }),
        ).catch((err) => console.error("[owner-email:booking]", err));
        await sendBuyerCheckoutEmail({
          to: returnEmail,
          subject:
            payment === "full"
              ? `Booking payment received · ${projectName}`
              : `Booking deposit received · ${projectName}`,
          lines: [
            `Thanks — we received your ${payment === "full" ? "payment" : "50% deposit"} for ${projectName}.`,
            "",
            `Package: ${pack.name}`,
            `Amount paid: ${paid}`,
            receiptUrl ? `Stripe receipt: ${receiptUrl}` : null,
            booking?.stems_url
              ? "The studio has your files and will follow up at this email."
              : "Send stems or a stereo bounce from Book Me if you have not already.",
            `Book Me: ${getConfiguredSiteUrl()}/book`,
          ],
          idempotencyKey: `booking-buyer-${session.id}`,
          logLabel: "buyer-email:booking",
        });
      }
    } else {
      console.error("[stripe:webhook] booking not fulfilled", session.id, expected, paidCents);
    }
    return;
  }

  if (kind === "tip") {
    const donationId = session.metadata?.donationId || "";
    const amountCents = Number(session.metadata?.amountCents || session.amount_total || 0);
    const donorName = session.metadata?.donorName || "Anonymous";
    const message = session.metadata?.message || null;
    const shoutout = session.metadata?.shoutout === "1";
    const source = session.metadata?.source || "modal";
    const paymentIntent =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id || null;

    if (admin) {
      if (donationId) {
        await admin
          .from("donations")
          .update({
            status: "paid",
            amount_cents: Number.isFinite(amountCents) && amountCents > 0 ? amountCents : undefined,
            donor_name: donorName,
            message: message || null,
            shoutout_public: shoutout,
            stripe_session_id: session.id,
            stripe_payment_intent: paymentIntent,
            email: buyerEmail || null,
            user_id: userId || null,
            source,
            updated_at: new Date().toISOString(),
          })
          .eq("id", donationId);
      } else {
        await admin.from("donations").upsert(
          {
            amount_cents: Number.isFinite(amountCents) && amountCents > 0 ? amountCents : 100,
            donor_name: donorName,
            message: message || null,
            shoutout_public: shoutout,
            status: "paid",
            stripe_session_id: session.id,
            stripe_payment_intent: paymentIntent,
            email: buyerEmail || null,
            user_id: userId || null,
            source,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "stripe_session_id" },
        );
      }
    }

    await sendOwnerAlert({
      kind: "tip",
      subject: `New tip · ${paid}`,
      text: `Tip ${paid} from ${donorName}.\nEmail: ${buyerEmail || "—"}\nShoutout: ${shoutout ? "yes" : "no"}`,
    });

    await sendOwnerCopy({
      replyTo: buyerEmail || undefined,
      subject: `Tip received · ${paid}`,
      text: formatOwnerBlock([
        "Tip jar payment",
        "",
        `Amount: ${paid}`,
        `From: ${donorName}`,
        `Email: ${buyerEmail || "—"}`,
        `User ID: ${userId || "—"}`,
        `Shoutout public: ${shoutout ? "Yes" : "No"}`,
        `Message: ${message || "—"}`,
        `Source: ${source}`,
        `Stripe session: ${session.id}`,
        `Donation id: ${donationId || "—"}`,
        `Receipt: ${receiptUrl || "—"}`,
      ]),
    }).catch((err) => console.error("[owner-copy:tip]", err));

    if (buyerEmail) {
      await sendEmail({
        to: buyerEmail,
        subject: `Thanks for the tip · ${BRAND_NAME}`,
        text: formatOwnerBlock([
          `Appreciate the support — tip of ${paid} received.`,
          "",
          receiptUrl ? `Receipt: ${receiptUrl}` : null,
          "",
          `— ${BRAND_NAME}`,
        ]),
      }).catch((err) => console.error("[buyer-email:tip]", err));
    }
    return;
  }

  if (kind === "membership") {
    const tier = session.metadata?.tier === "vip" ? "vip" : "insider";
    const period = session.mode === "subscription" ? "monthly subscription" : "checkout";
    const subscriptionId =
      typeof session.subscription === "string"
        ? session.subscription
        : session.subscription?.id || "";
    const customerId =
      typeof session.customer === "string" ? session.customer : session.customer?.id || "";

    if (admin && userId) {
      await updateProfileRow(admin, userId, {
        membership_tier: tier,
        ...(customerId ? { stripe_customer_id: customerId } : {}),
        ...(subscriptionId ? { stripe_subscription_id: subscriptionId } : {}),
      });
      await insertActivity(admin, userId, {
        kind: "account",
        title: "Membership activated",
        detail: `Tier set to ${tier} via Stripe Checkout`,
      }).catch(() => undefined);
    } else if (!admin) {
      console.info("[stripe:webhook] Supabase not configured — skipped membership persistence");
    }

    await sendOwnerCopy({
      replyTo: buyerEmail || undefined,
      subject: `Membership activated · ${tier.toUpperCase()}`,
      text: formatOwnerBlock([
        "Membership checkout completed",
        "",
        `Subscriber name: ${legalName || session.customer_details?.name || "—"}`,
        `Subscriber email: ${buyerEmail || "—"}`,
        `User ID: ${userId || "—"}`,
        `Tier: ${tier === "vip" ? "VIP" : "Insider"}`,
        `Billing: ${period}`,
        `Amount paid: ${paid}`,
        `Stripe session: ${session.id}`,
        `Customer: ${customerId || "—"}`,
        `Subscription: ${subscriptionId || "—"}`,
        `Receipt / invoice URL: ${receiptUrl || "—"}`,
      ]),
    }).catch((err) => console.error("[owner-copy:membership]", err));

    if (buyerEmail) {
      const siteUrl = getConfiguredSiteUrl();
      await sendEmail({
        to: buyerEmail,
        subject: `${BRAND_NAME} ${tier === "vip" ? "VIP" : "Insider"} membership active`,
        text: formatOwnerBlock([
          `Your ${tier === "vip" ? "VIP" : "Insider"} membership is active.`,
          "",
          `Amount paid: ${paid}`,
          receiptUrl ? `Receipt: ${receiptUrl}` : null,
          `Manage account: ${siteUrl}/account`,
          `Members: ${siteUrl}/members`,
          "",
          `— ${BRAND_NAME}`,
        ]),
      }).catch((err) => console.error("[buyer-email:membership]", err));
    }
  }
}

async function onPaymentIntentSucceeded(intent: Stripe.PaymentIntent) {
  if (intent.metadata?.kind !== "instant_master") return;
  await fulfillPaidInstantMaster({
    jobId: intent.metadata?.jobId || "",
    paymentIntent: intent.id,
    email: intent.receipt_email || intent.metadata?.email || "",
  });
}

function subscriptionIdFromInvoice(invoice: Stripe.Invoice): string | null {
  const details = invoice.parent?.subscription_details?.subscription;
  if (typeof details === "string") return details;
  if (details && typeof details === "object" && "id" in details) return details.id;
  return null;
}

async function onInvoicePaid(invoice: Stripe.Invoice) {
  const admin = createAdminClient();
  const subscriptionId = subscriptionIdFromInvoice(invoice);
  if (!subscriptionId) return;

  const stripe = getStripe();
  if (!stripe) return;
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const userId = subscription.metadata?.userId;
  const tier = subscription.metadata?.tier === "vip" ? "vip" : subscription.metadata?.tier === "insider" ? "insider" : null;
  const email = subscription.metadata?.email || invoice.customer_email || "";
  const periodStart = invoice.period_start
    ? new Date(invoice.period_start * 1000).toISOString().slice(0, 10)
    : "—";
  const periodEnd = invoice.period_end
    ? new Date(invoice.period_end * 1000).toISOString().slice(0, 10)
    : "—";

  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer?.id || "";

  if (admin && userId && tier) {
    await updateProfileRow(admin, userId, {
      membership_tier: tier,
      ...(customerId ? { stripe_customer_id: customerId } : {}),
      stripe_subscription_id: subscriptionId,
    });
    await insertActivity(admin, userId, {
      kind: "account",
      title: "Membership invoice paid",
      detail: `${tier} subscription renewed`,
    }).catch(() => undefined);
  }

  await sendOwnerCopy({
    replyTo: email || undefined,
    subject: `Membership invoice paid · ${(tier || "member").toUpperCase()}`,
    text: formatOwnerBlock([
      "Membership invoice.paid",
      "",
      `Subscriber email: ${email || "—"}`,
      `User ID: ${userId || "—"}`,
      `Tier: ${tier === "vip" ? "VIP" : tier === "insider" ? "Insider" : "—"}`,
      `Billing period: ${periodStart} → ${periodEnd}`,
      `Amount paid: ${moneyFromCents(invoice.amount_paid)}`,
      `Invoice ID: ${invoice.id}`,
      `Customer: ${customerId || "—"}`,
      `Subscription: ${subscriptionId}`,
      `Hosted invoice URL: ${invoice.hosted_invoice_url || "—"}`,
      `Invoice PDF: ${invoice.invoice_pdf || "—"}`,
    ]),
  }).catch((err) => console.error("[owner-copy:invoice]", err));
}

async function onSubscriptionDeleted(subscription: Stripe.Subscription) {
  const admin = createAdminClient();
  const userId = subscription.metadata?.userId;
  const email = subscription.metadata?.email || "";

  if (admin && userId) {
    await updateProfileRow(admin, userId, {
      membership_tier: "free",
      stripe_subscription_id: null,
    });
    await insertActivity(admin, userId, {
      kind: "account",
      title: "Membership ended",
      detail: "Subscription deleted — tier set to Free",
    }).catch(() => undefined);
  }

  await sendOwnerCopy({
    replyTo: email || undefined,
    subject: "Membership ended",
    text: formatOwnerBlock([
      "Subscription deleted",
      "",
      `Subscriber email: ${email || "—"}`,
      `User ID: ${userId || "—"}`,
      `Subscription: ${subscription.id}`,
      `Previous tier metadata: ${subscription.metadata?.tier || "—"}`,
    ]),
  }).catch((err) => console.error("[owner-copy:sub-deleted]", err));
}
