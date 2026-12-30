import type Stripe from "stripe";
import { BRAND_NAME } from "@/lib/brand";
import { BEATS, licenseById, packageById } from "@/lib/catalog";
import {
  formatOwnerBlock,
  moneyFromCents,
  sendOwnerCopy,
} from "@/lib/owner-notify";
import {
  billedToName,
  formatInvoiceDate,
  invoiceIdFromSession,
  metaCents,
  podcastInvoiceNotes,
  sendBuyerInvoiceEmail,
  type InvoiceLineItem,
} from "@/lib/invoice-email";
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
import { isPodcastPackageId } from "@/lib/podcast";
import { podcastPackageForBooking, updatePodcastBookingDetail } from "@/lib/podcast-server";
import { insertActivity, insertOrder, updateProfileRow } from "@/lib/supabase/studio";
import { abandonStudioCheckout, confirmStudioOrder, fulfillBalancePayment } from "@/lib/studio/fulfillment";
import { fulfillCustomInvoicePayment } from "@/lib/studio/custom-invoices";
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

async function chargedCheckoutLines(session: Stripe.Checkout.Session): Promise<InvoiceLineItem[]> {
  const stripe = getStripe();
  if (!stripe) return [];
  try {
    const listed = await stripe.checkout.sessions.listLineItems(session.id, { limit: 100 });
    return listed.data
      .map((item) => {
        const quantity = item.quantity && item.quantity > 0 ? item.quantity : 1;
        const amountCents =
          typeof item.amount_subtotal === "number"
            ? item.amount_subtotal
            : typeof item.amount_total === "number"
              ? item.amount_total
              : 0;
        return {
          label: (item.description || "Item").trim() || "Item",
          amountCents,
          quantity,
        };
      })
      .filter((item) => item.label);
  } catch (err) {
    console.info("[stripe:webhook] line item lookup skipped", err instanceof Error ? err.message : err);
    return [];
  }
}

function bookingInvoiceLines(input: {
  session: Stripe.Checkout.Session;
  packageName: string;
  quotedCents: number;
  rush: boolean;
}): InvoiceLineItem[] {
  const packageBase = metaCents(input.session.metadata?.packageBaseCents);
  const extraTracksFee = metaCents(input.session.metadata?.extraAlbumTracksFeeCents);
  const extraTracksCount = Number(input.session.metadata?.extraAlbumTracks || 0) || 0;
  const rushFee = metaCents(input.session.metadata?.rushFeeCents);
  const extraFee = metaCents(input.session.metadata?.extraRevisionFeeCents);
  const stemsFee = metaCents(input.session.metadata?.mixedStemsFeeCents);
  const skipFee = metaCents(input.session.metadata?.queueSkipFeeCents);
  const extraTracks = extraTracksFee != null && extraTracksFee > 0 ? extraTracksFee : 0;
  const stems = stemsFee != null && stemsFee > 0 ? stemsFee : 0;
  const skip = skipFee != null && skipFee > 0 ? skipFee : 0;
  const extra = extraFee != null && extraFee > 0 ? extraFee : 0;
  const rush = input.rush && rushFee != null && rushFee > 0 ? rushFee : 0;
  const hasSplit = packageBase != null || extraTracks > 0 || rush > 0 || extra > 0 || stems > 0 || skip > 0;

  if (!hasSplit) {
    const label = input.rush ? `${input.packageName} · Rush Turnaround` : input.packageName;
    return [{ label, amountCents: input.quotedCents }];
  }

  const lines: InvoiceLineItem[] = [];
  const baseName = input.packageName
    .replace(/\s+\+\s+(?:\+\d+ extra tracks?|Mixed stems|Queue Skip)/g, "")
    .trim() || input.packageName;
  const packageAmount =
    packageBase != null && packageBase > 0
      ? packageBase
      : Math.max(0, input.quotedCents - extraTracks - rush - extra - stems - skip);
  const packageLabel =
    input.rush && rush <= 0 ? `${baseName} · Rush Turnaround` : baseName;
  if (packageAmount > 0) {
    lines.push({ label: packageLabel, amountCents: packageAmount });
  }
  if (extraTracks > 0) {
    lines.push({
      label: extraTracksCount > 0 ? `Additional album tracks (${extraTracksCount})` : "Additional album tracks",
      amountCents: extraTracks,
    });
  }
  if (rush > 0) {
    lines.push({ label: "Rush Turnaround", amountCents: rush });
  }
  if (extra > 0) {
    lines.push({ label: "Extra revision", amountCents: extra });
  }
  if (stems > 0) {
    lines.push({ label: "Mixed stems", amountCents: stems });
  }
  if (skip > 0) {
    lines.push({ label: "Queue Skip", amountCents: skip });
  }

  if (lines.length === 0) {
    return [{ label: input.packageName, amountCents: input.quotedCents }];
  }
  return lines;
}

function sessionDiscountCents(session: Stripe.Checkout.Session) {
  const discount = session.total_details?.amount_discount;
  return typeof discount === "number" && discount > 0 ? discount : 0;
}

function sessionSubtotalCents(session: Stripe.Checkout.Session, lines: InvoiceLineItem[]) {
  if (typeof session.amount_subtotal === "number" && session.amount_subtotal >= 0) {
    return session.amount_subtotal;
  }
  const fromLines = lines.reduce((sum, line) => sum + line.amountCents, 0);
  if (fromLines > 0) return fromLines;
  return session.amount_total ?? 0;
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
  if (session.metadata?.studioOrder === "1" && session.metadata.bookingId) {
    const admin = createAdminClient();
    if (admin) await abandonStudioCheckout(admin, session.metadata.bookingId);
  }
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

  if (kind === "booking_balance") {
    if (!admin) throw new Error("Supabase unavailable for balance payment.");
    await fulfillBalancePayment(admin, session, receiptUrl);
    return;
  }

  if (kind === "custom_invoice") {
    if (!admin) throw new Error("Supabase unavailable for custom invoice payment.");
    await fulfillCustomInvoicePayment(admin, session, receiptUrl);
    return;
  }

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
      const charged = await chargedCheckoutLines(session);
      const amountPaid = session.amount_total ?? 0;
      const lineItems =
        charged.length > 0
          ? charged
          : [{ label: "Instant AI Master", amountCents: amountPaid }];
      const previewUrl = jobId
        ? `${siteUrl}/book?masterJob=${encodeURIComponent(jobId)}`
        : `${siteUrl}/book?tab=ai-master`;
      await sendBuyerInvoiceEmail({
        to: buyerEmail,
        invoice: {
          invoiceId: invoiceIdFromSession("AIM-", session.id),
          paymentDate: formatInvoiceDate(session.created),
          paymentStatus: "Paid in Full",
          billedToName: billedToName(legalName, buyerEmail),
          billedToEmail: buyerEmail,
          lineItems,
          subtotalCents: sessionSubtotalCents(session, lineItems),
          discountCents: sessionDiscountCents(session),
          amountPaidCents: amountPaid,
          receiptUrl,
          links: [{ label: "A/B preview and status", url: previewUrl }],
          notes: [
            "We will email the download link when the automated master is ready. Instant AI Master is a loudness pass that complements human studio mixing and mastering.",
          ],
          subject: `Instant AI Master invoice · ${BRAND_NAME}`,
        },
        idempotencyKey: `instant-master-paid-${session.id}`,
        logLabel: "buyer-email:instant-master",
      });
    }
    return;
  }

  if (kind === "merch") {
    await recordPaidMerchOrder(session);
    if (buyerEmail) {
      const charged = await chargedCheckoutLines(session);
      const amountPaid = session.amount_total ?? 0;
      const quantity = Math.max(1, Number.parseInt(session.metadata?.quantity || "1", 10) || 1);
      const option = session.metadata?.selectedOption?.trim();
      const fallbackLabel = option ? `Merch · ${option}` : "Merch order";
      const lineItems =
        charged.length > 0
          ? charged
          : [{ label: fallbackLabel, amountCents: amountPaid, quantity }];
      const merchName =
        session.collected_information?.shipping_details?.name ||
        session.customer_details?.name ||
        legalName;
      await sendBuyerInvoiceEmail({
        to: buyerEmail,
        invoice: {
          invoiceId: invoiceIdFromSession("MERCH-", session.id),
          paymentDate: formatInvoiceDate(session.created),
          paymentStatus: "Paid in Full",
          billedToName: billedToName(merchName, buyerEmail),
          billedToEmail: buyerEmail,
          lineItems,
          subtotalCents: sessionSubtotalCents(session, lineItems),
          discountCents: sessionDiscountCents(session),
          amountPaidCents: amountPaid,
          receiptUrl,
          links: [{ label: "Merch", url: `${getConfiguredSiteUrl()}/merch` }],
          notes: [
            quantity > 1 ? `Quantity: ${quantity}` : "",
            option ? `Option: ${option}` : "",
            "The studio will follow up on fulfillment at this email.",
          ].filter(Boolean),
          subject: `Merch invoice · ${BRAND_NAME}`,
        },
        idempotencyKey: `merch-buyer-${session.id}`,
        logLabel: "buyer-email:merch",
      });
    }
    return;
  }

  if (kind === "cart") {
    const items = parseCartItems(session.metadata?.items ?? "[]");
    const labels = items.map(labelForItem);
    const masteringLabel = ((metaCents(session.metadata?.masteringCents) ?? INSTANT_MASTER_PRICE_USD * 100) / 100).toFixed(2);
    if (session.metadata?.mastering === "1") {
      labels.push(`Instant AI Mastering · $${masteringLabel}`);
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
        `Mastering add-on: ${session.metadata?.mastering === "1" ? `Yes ($${masteringLabel})` : "No"}`,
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

    // Buyer confirmation — no DOB / split sheets / R2 signed URLs (owner-only / account-gated).
    // Resend failures are logged only — never fail the Stripe webhook. Idempotent via stripe_events + Resend key.
    if (buyerEmail) {
      const charged = await chargedCheckoutLines(session);
      const fallbackLines: InvoiceLineItem[] = labels.map((label, index) => ({
        label,
        amountCents: Math.round((items[index]?.price ?? 0) * 100),
      }));
      if (session.metadata?.mastering === "1" && charged.length === 0) {
        const beatSum = fallbackLines.reduce((sum, line) => sum + line.amountCents, 0);
        const subtotal = session.amount_subtotal ?? beatSum;
        fallbackLines.push({
          label: "Instant AI Mastering",
          amountCents: Math.max(0, subtotal - beatSum),
        });
      }
      const lineItems = charged.length > 0 ? charged : fallbackLines;
      const discountCents = sessionDiscountCents(session);
      await sendBuyerInvoiceEmail({
        to: buyerEmail,
        invoice: {
          invoiceId: orderNumber,
          paymentDate: formatInvoiceDate(session.created),
          paymentStatus: "Paid in Full",
          billedToName: billedToName(legalName, buyerEmail),
          billedToEmail: buyerEmail,
          lineItems,
          subtotalCents: sessionSubtotalCents(session, lineItems),
          discountCents,
          discountLabel: promoCode || undefined,
          amountPaidCents: session.amount_total ?? 0,
          receiptUrl,
          links: [
            { label: "Download Your Files", url: `${siteUrl}/account` },
            { label: "License terms", url: `${siteUrl}/licensing` },
            { label: "Refunds", url: `${siteUrl}/refund-policy` },
          ],
          notes: [
            promoCode && discountCents <= 0 ? `Promo code applied: ${promoCode}` : "",
            "Your files stay in your Account — re-download anytime. We do not attach oversized lease files to email.",
            "If a file is corrupt or the wrong beat, reply within 24 hours with your order number.",
          ].filter(Boolean),
          subject: `${BRAND_NAME} invoice · ${orderNumber}`,
        },
        idempotencyKey: `checkout-buyer-order-${orderNumber}`,
        logLabel: "buyer-email:cart",
      });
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
      const charged = await chargedCheckoutLines(session);
      const amountPaid = session.amount_total ?? 0;
      const lineItems =
        charged.length > 0
          ? charged
          : [{ label: packIds.length > 1 ? "Pack order" : "Pack download", amountCents: amountPaid }];
      const downloadLinks = links
        .map((entry) => {
          const splitAt = entry.indexOf(": ");
          if (splitAt <= 0) return null;
          return { label: `Download ${entry.slice(0, splitAt)}`, url: entry.slice(splitAt + 2) };
        })
        .filter((link): link is { label: string; url: string } => Boolean(link?.url));
      await sendBuyerInvoiceEmail({
        to: buyerEmail,
        invoice: {
          invoiceId: invoiceIdFromSession("PACK-", session.id),
          paymentDate: formatInvoiceDate(session.created),
          paymentStatus: "Paid in Full",
          billedToName: billedToName(legalName || session.customer_details?.name, buyerEmail),
          billedToEmail: buyerEmail,
          lineItems,
          subtotalCents: sessionSubtotalCents(session, lineItems),
          discountCents: sessionDiscountCents(session),
          discountLabel: session.metadata?.promoCode || undefined,
          amountPaidCents: amountPaid,
          receiptUrl,
          links: downloadLinks,
          notes: downloadLinks.length
            ? ["Download links expire in 7 days. Keep a local copy."]
            : ["Downloads will follow from the studio if a file was not ready."],
          subject: `Pack invoice · ${BRAND_NAME}`,
        },
        idempotencyKey: `packs-${session.id}`,
        logLabel: "buyer-email:packs",
      });
    }
    return;
  }

  if (kind === "booking") {
    const bookingId = session.metadata?.bookingId || "";
    const expected = Number(session.metadata?.dueTodayCents || 0);
    const paidCents = session.amount_total ?? 0;
    const isStudioOrder = session.metadata?.studioOrder === "1";
    if (isStudioOrder && !admin) throw new Error("Supabase unavailable for booking payment.");
    if (admin && bookingId && expected >= 50 && paidCents === expected) {
      const studio = isStudioOrder
        ? await confirmStudioOrder(admin, bookingId, { paidCents, sessionId: session.id, receiptUrl })
        : null;
      if (studio && !studio.transitioned) return;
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
      const isPodcast = isPodcastPackageId(String(booking?.package_id || "")) || Boolean(session.metadata?.podcastTier);
      const podcast = isPodcast && booking ? await podcastPackageForBooking(admin, booking) : null;
      if (isPodcast) {
        await updatePodcastBookingDetail(admin, bookingId, {
          amount_paid_cents: paidCents,
          paid_at: new Date().toISOString(),
          stripe_session_id: session.id,
        });
      }
      const pack =
        podcast?.pack ??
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
            externalLink:
              podcast?.detail?.extra_link ||
              (booking?.stems_url && /^https?:\/\//i.test(String(booking.stems_url)) ? String(booking.stems_url) : null),
            turnaround: isPodcast
              ? session.metadata?.podcastTurnaround || podcast?.turnaround
              : studio?.order?.turnaround_label || undefined,
            dueDate: session.metadata?.desiredDate || null,
            notes: String(booking?.mix_notes || booking?.editing_notes || ""),
            referenceUrl: String(booking?.reference_url || ""),
            bookingId,
            rush: Boolean(booking?.rush),
          }),
        ).catch((err) => console.error("[owner-email:booking]", err));
        if (studio) return;
        const quotedCents =
          typeof booking?.quoted_price_cents === "number"
            ? booking.quoted_price_cents
            : Number(session.metadata?.quotedPriceCents || 0) || paidCents;
        const remainingCents = payment === "full" ? 0 : Math.max(0, quotedCents - paidCents);
        const packageLabel = String(booking?.package_name || pack.name);
        const lineItems = bookingInvoiceLines({
          session,
          packageName: packageLabel,
          quotedCents,
          rush: Boolean(booking?.rush) || session.metadata?.rush === "true",
        });
        const bookUrl = bookingId
          ? `${getConfiguredSiteUrl()}/book?${isPodcast ? "tab=podcast&" : ""}booking=${encodeURIComponent(bookingId)}`
          : `${getConfiguredSiteUrl()}/book`;
        await sendBuyerInvoiceEmail({
          to: returnEmail,
          invoice: {
            invoiceId: bookingId ? `BOOK-${bookingId.slice(0, 8).toUpperCase()}` : invoiceIdFromSession("BOOK-", session.id),
            paymentDate: formatInvoiceDate(session.created),
            paymentStatus: payment === "full" ? "Paid in Full" : "50% Deposit Paid",
            billedToName: billedToName(String(booking?.client_name || legalName), returnEmail),
            billedToEmail: returnEmail,
            lineItems,
            subtotalCents: quotedCents,
            amountPaidCents: paidCents,
            remainingBalanceCents: remainingCents,
            receiptUrl,
            links: [{ label: "Booking status", url: bookUrl }],
            notes: [
              `Project: ${projectName}`,
              ...podcastInvoiceNotes(session.metadata),
              booking?.stems_url
                ? "The studio has your files and will follow up at this email."
                : isPodcast
                  ? "Send your podcast files from Book Me if you have not already."
                  : "Send stems or a stereo bounce from Book Me if you have not already.",
            ],
            subject:
              payment === "full"
                ? `Booking invoice · ${projectName}`
                : `Booking deposit invoice · ${projectName}`,
          },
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
      const charged = await chargedCheckoutLines(session);
      const amountPaid = session.amount_total ?? amountCents;
      const lineItems =
        charged.length > 0 ? charged : [{ label: `Tip from ${donorName}`, amountCents: amountPaid }];
      await sendBuyerInvoiceEmail({
        to: buyerEmail,
        invoice: {
          invoiceId: donationId
            ? `TIP-${donationId.slice(0, 8).toUpperCase()}`
            : invoiceIdFromSession("TIP-", session.id),
          paymentDate: formatInvoiceDate(session.created),
          paymentStatus: "Paid in Full",
          billedToName: billedToName(donorName, buyerEmail),
          billedToEmail: buyerEmail,
          lineItems,
          subtotalCents: sessionSubtotalCents(session, lineItems),
          amountPaidCents: amountPaid,
          receiptUrl,
          notes: ["Appreciate the support."],
          subject: `Tip receipt · ${BRAND_NAME}`,
        },
        idempotencyKey: `tip-buyer-${session.id}`,
        logLabel: "buyer-email:tip",
      });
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
      const charged = await chargedCheckoutLines(session);
      const amountPaid = session.amount_total ?? 0;
      const tierLabel = tier === "vip" ? "VIP" : "Insider";
      const lineItems =
        charged.length > 0
          ? charged
          : [{ label: `${tierLabel} membership`, amountCents: amountPaid }];
      await sendBuyerInvoiceEmail({
        to: buyerEmail,
        invoice: {
          invoiceId: invoiceIdFromSession("MEM-", session.id),
          paymentDate: formatInvoiceDate(session.created),
          paymentStatus: "Paid in Full",
          billedToName: billedToName(legalName || session.customer_details?.name, buyerEmail),
          billedToEmail: buyerEmail,
          lineItems,
          subtotalCents: sessionSubtotalCents(session, lineItems),
          discountCents: sessionDiscountCents(session),
          amountPaidCents: amountPaid,
          receiptUrl,
          links: [
            { label: "Manage account", url: `${siteUrl}/account` },
            { label: "Members", url: `${siteUrl}/members` },
          ],
          subject: `${BRAND_NAME} ${tierLabel} membership invoice`,
        },
        idempotencyKey: `membership-buyer-${session.id}`,
        logLabel: "buyer-email:membership",
      });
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
