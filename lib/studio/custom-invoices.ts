import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import type { AuditActor } from "@/lib/audit-log";
import { writeAuditLog } from "@/lib/audit-log";
import { BRAND_NAME } from "@/lib/brand";
import { packageById, packageDueTodayCents } from "@/lib/catalog";
import { buildBrandedEmail, escapeEmailHtml } from "@/lib/email-template";
import { isEmail } from "@/lib/format";
import { buildInvoiceEmail, formatInvoiceDate, renderEmailSections, type InvoiceSection } from "@/lib/invoice-email";
import { moneyFromCents } from "@/lib/owner-notify";
import { isPodcastPackageId } from "@/lib/podcast";
import { sendEmail } from "@/lib/resend";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import { getStripe, mapStripeError, truncateStripeMeta } from "@/lib/stripe";
import { STUDIO_TZ } from "@/lib/studio/calendar";
import { sendStudioOwnerAlert } from "@/lib/studio/emails";
import { confirmStudioOrder } from "@/lib/studio/fulfillment";
import { balanceCents, getOrder, orderLinks, orderPath, orderToken, updateOrder, UUID_RE } from "@/lib/studio/orders";
import { loadStudioConfig, logError } from "@/lib/studio/server-config";
import type { CustomInvoiceRow, CustomInvoiceView, LineItem, StudioOrderRow } from "@/lib/studio/types";

export type CreateCustomInvoiceInput = {
  clientName: string;
  clientEmail: string;
  title: string;
  description?: string;
  totalCents: number;
  paymentMode: "deposit" | "full";
  notes?: string;
  dueDate?: string | null;
  turnaroundNote?: string;
  serviceId?: string | null;
  linkedBookingId?: string | null;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function formatDueDate(isoDate: string | null) {
  if (!isoDate || !DATE_RE.test(isoDate)) return null;
  const parsed = Date.parse(`${isoDate}T12:00:00Z`);
  if (!Number.isFinite(parsed)) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(parsed));
}

function isoFromUnix(unixSeconds: number | null | undefined) {
  if (!unixSeconds || !Number.isFinite(unixSeconds)) return null;
  return new Date(unixSeconds * 1000).toISOString();
}

function invoiceBalanceCents(row: Pick<CustomInvoiceRow, "status" | "total_cents" | "amount_paid_cents" | "initial_due_cents">) {
  if (row.status === "paid_in_full" || row.status === "cancelled") return 0;
  if (row.status === "deposit_paid") return Math.max(0, row.total_cents - row.amount_paid_cents);
  return Math.max(0, row.total_cents - row.initial_due_cents);
}

function categoryForService(serviceId: string | null) {
  if (!serviceId) return "custom";
  if (isPodcastPackageId(serviceId)) return "podcast";
  const pkg = packageById(serviceId);
  return pkg?.category ?? "custom";
}

export async function toCustomInvoiceView(
  admin: SupabaseClient,
  row: CustomInvoiceRow,
  order?: StudioOrderRow | null,
): Promise<CustomInvoiceView> {
  const targetOrder = order ?? (await getOrder(admin, row.order_id));
  const site = getConfiguredSiteUrl();
  const links = targetOrder
    ? await orderLinks(admin, targetOrder)
    : {
        order: `${site}/bookings/${row.order_id}`,
        admin: `${site}/admin?tab=orders&booking=${row.order_id}`,
      };
  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
    orderId: row.order_id,
    linkedBookingId: row.linked_booking_id,
    userId: row.user_id,
    clientName: row.client_name,
    clientEmail: row.client_email,
    serviceId: row.service_id,
    title: row.title,
    description: row.description,
    totalCents: row.total_cents,
    paymentMode: row.payment_mode,
    initialDueCents: row.initial_due_cents,
    amountPaidCents: row.amount_paid_cents,
    balanceCents: invoiceBalanceCents(row),
    status: row.status,
    notes: row.notes,
    dueDate: row.due_date,
    turnaroundNote: row.turnaround_note,
    checkoutUrl: row.checkout_url,
    checkoutExpiresAt: row.checkout_expires_at,
    balanceCheckoutUrl: row.balance_checkout_url,
    balanceExpiresAt: row.balance_expires_at,
    receiptUrl: row.receipt_url,
    balanceReceiptUrl: row.balance_receipt_url,
    sentAt: row.sent_at,
    lastSentAt: row.last_sent_at,
    resendCount: row.resend_count,
    depositPaidAt: row.deposit_paid_at,
    paidInFullAt: row.paid_in_full_at,
    cancelledAt: row.cancelled_at,
    cancelReason: row.cancel_reason,
    clientUrl: links.order,
    adminOrderUrl: links.admin,
    createdAt: row.created_at,
  };
}

export async function getCustomInvoice(admin: SupabaseClient, id: string): Promise<CustomInvoiceRow | null> {
  if (!UUID_RE.test(id)) return null;
  const { data, error } = await admin.from("studio_custom_invoices").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as CustomInvoiceRow | null) ?? null;
}

export async function getCustomInvoiceByOrderId(admin: SupabaseClient, orderId: string): Promise<CustomInvoiceRow | null> {
  if (!UUID_RE.test(orderId)) return null;
  const { data, error } = await admin.from("studio_custom_invoices").select("*").eq("order_id", orderId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as CustomInvoiceRow | null) ?? null;
}

export async function listCustomInvoices(admin: SupabaseClient, statusFilter?: string | null) {
  let query = admin.from("studio_custom_invoices").select("*").order("created_at", { ascending: false }).limit(100);
  if (statusFilter && ["sent", "deposit_paid", "paid_in_full", "cancelled"].includes(statusFilter)) {
    query = query.eq("status", statusFilter);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as CustomInvoiceRow[];
  const orderIds = rows.map((r) => r.order_id);
  const orderMap = new Map<string, StudioOrderRow>();
  if (orderIds.length) {
    const { data: orders } = await admin.from("studio_orders").select("*").in("order_id", orderIds);
    for (const o of (orders ?? []) as StudioOrderRow[]) orderMap.set(o.order_id, o);
  }
  return Promise.all(rows.map((row) => toCustomInvoiceView(admin, row, orderMap.get(row.order_id) ?? null)));
}

async function expireStripeSessionSafe(stripe: Stripe, sessionId: string | null | undefined) {
  if (!sessionId) return;
  try {
    const existing = await stripe.checkout.sessions.retrieve(sessionId);
    if (existing.status === "open") {
      await stripe.checkout.sessions.expire(sessionId);
    }
  } catch {
    /* ignore expired / mock / missing sessions */
  }
}

async function createInitialStripeCheckout(input: {
  stripe: Stripe;
  invoice: CustomInvoiceRow;
  token: string;
  attempt: number;
}) {
  const site = getConfiguredSiteUrl();
  const isDeposit = input.invoice.payment_mode === "deposit";
  const balance = Math.max(0, input.invoice.total_cents - input.invoice.initial_due_cents);
  const productName = isDeposit
    ? `${input.invoice.title} · 50% Non-Refundable Deposit`
    : `${input.invoice.title} · Pay in Full`;
  const descriptionParts = [
    input.invoice.description,
    isDeposit
      ? `Total ${moneyFromCents(input.invoice.total_cents)} — remaining 50% (${moneyFromCents(balance)}) due before final release.`
      : `Full payment for invoice ${input.invoice.invoice_number}.`,
    input.invoice.turnaround_note ? `Turnaround: ${input.invoice.turnaround_note}` : "",
  ].filter(Boolean);

  const metadata: Record<string, string> = {
    kind: "custom_invoice",
    studioOrder: "1",
    invoiceId: input.invoice.id,
    invoiceNumber: input.invoice.invoice_number,
    bookingId: input.invoice.order_id,
    payment: input.invoice.payment_mode,
    quotedPriceCents: String(input.invoice.total_cents),
    dueTodayCents: String(input.invoice.initial_due_cents),
    packageName: truncateStripeMeta(input.invoice.title, 120),
    projectTitle: truncateStripeMeta(input.invoice.title, 200),
    returnEmail: truncateStripeMeta(input.invoice.client_email, 120),
    email: truncateStripeMeta(input.invoice.client_email, 120),
  };

  // Stripe invoice_creation is intentionally omitted (stays off).
  const session = await input.stripe.checkout.sessions.create(
    {
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: input.invoice.initial_due_cents,
            product_data: {
              name: truncateStripeMeta(productName, 120),
              description: truncateStripeMeta(descriptionParts.join(" · "), 200),
            },
          },
        },
      ],
      success_url: `${site}${orderPath(input.invoice.order_id, input.token, { checkout: "success" })}`,
      cancel_url: `${site}${orderPath(input.invoice.order_id, input.token, { checkout: "cancel" })}`,
      customer_email: input.invoice.client_email,
      client_reference_id: input.invoice.order_id,
      metadata,
      payment_intent_data: { metadata },
    },
    { idempotencyKey: `custom-invoice-${input.invoice.id}-init-${input.attempt}` },
  );

  if (!session.url) throw new Error("Stripe did not return a checkout URL.");
  return {
    id: session.id,
    url: session.url,
    expiresAt: isoFromUnix(session.expires_at) ?? new Date(Date.now() + 24 * 3600_000).toISOString(),
  };
}

async function createBalanceStripeCheckoutForInvoice(input: {
  stripe: Stripe;
  invoice: CustomInvoiceRow;
  token: string;
  attempt: number;
}) {
  const remaining = Math.max(0, input.invoice.total_cents - input.invoice.amount_paid_cents);
  if (remaining < 50) throw new Error("No remaining balance is due on this invoice.");

  const site = getConfiguredSiteUrl();
  const metadata: Record<string, string> = {
    kind: "booking_balance",
    bookingId: input.invoice.order_id,
    invoiceId: input.invoice.id,
    invoiceNumber: input.invoice.invoice_number,
    balanceCents: String(remaining),
    email: truncateStripeMeta(input.invoice.client_email, 120),
    projectTitle: truncateStripeMeta(input.invoice.title, 200),
  };

  // Stripe invoice_creation is intentionally omitted (stays off).
  const session = await input.stripe.checkout.sessions.create(
    {
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: remaining,
            product_data: {
              name: truncateStripeMeta(`${input.invoice.title} · Remaining 50% Balance`, 120),
              description: truncateStripeMeta(`Final balance for invoice ${input.invoice.invoice_number}`, 200),
            },
          },
        },
      ],
      success_url: `${site}${orderPath(input.invoice.order_id, input.token, { balance: "success" })}`,
      cancel_url: `${site}${orderPath(input.invoice.order_id, input.token, { balance: "cancel" })}`,
      customer_email: input.invoice.client_email,
      client_reference_id: input.invoice.order_id,
      metadata,
      payment_intent_data: { metadata },
    },
    { idempotencyKey: `custom-invoice-${input.invoice.id}-bal-${remaining}-${input.attempt}` },
  );

  if (!session.url) throw new Error("Stripe did not return a balance checkout URL.");
  return {
    id: session.id,
    url: session.url,
    expiresAt: isoFromUnix(session.expires_at) ?? new Date(Date.now() + 24 * 3600_000).toISOString(),
  };
}

export async function sendCustomInvoiceEmail(input: {
  admin: SupabaseClient;
  invoice: CustomInvoiceRow;
  order: StudioOrderRow;
  payUrl: string;
  mode: "initial" | "balance";
  idempotencyKey: string;
}) {
  const [links, config] = await Promise.all([orderLinks(input.admin, input.order), loadStudioConfig(input.admin)]);
  const isBalance = input.mode === "balance";
  const isDeposit = input.invoice.payment_mode === "deposit";
  const dueLabel = formatDueDate(input.invoice.due_date);
  const dueAmount = isBalance
    ? Math.max(0, input.invoice.total_cents - input.invoice.amount_paid_cents)
    : input.invoice.initial_due_cents;
  const remainingAfter = isBalance
    ? 0
    : isDeposit
      ? Math.max(0, input.invoice.total_cents - input.invoice.initial_due_cents)
      : 0;

  const lineItems: LineItem[] = [
    {
      label: input.invoice.description
        ? `${input.invoice.title} — ${input.invoice.description}`
        : input.invoice.title,
      amountCents: input.invoice.total_cents,
    },
  ];

  const detailLines = [
    isBalance
      ? `Remaining 50% balance due now: ${moneyFromCents(dueAmount)} (Deposit paid: ${moneyFromCents(input.invoice.amount_paid_cents)}).`
      : isDeposit
        ? `Amount due now (50% Non-Refundable Deposit): ${moneyFromCents(dueAmount)} · Remaining 50% balance due before final release: ${moneyFromCents(remainingAfter)}.`
        : `Amount due now (Pay in Full): ${moneyFromCents(dueAmount)}.`,
    dueLabel ? `Due date: ${dueLabel}` : "",
    input.invoice.turnaround_note ? `Estimated turnaround: ${input.invoice.turnaround_note}` : "",
    input.invoice.notes ? `Studio notes: ${input.invoice.notes}` : "",
    "Stripe Checkout links expire after 24 hours. If your link expires, open your invoice page below to generate a fresh link automatically.",
  ].filter(Boolean);

  const sections: InvoiceSection[] = [
    {
      title: isBalance ? "Pay remaining 50% balance" : "Pay your invoice",
      lines: detailLines,
      buttons: [
        {
          label: isBalance ? `Pay Remaining Balance (${moneyFromCents(dueAmount)})` : `Pay Invoice (${moneyFromCents(dueAmount)})`,
          url: input.payUrl,
          primary: true,
        },
        { label: "View Invoice & Status", url: links.order },
      ],
      links: [{ label: "View all bookings in my profile", url: links.profile }],
    },
  ];

  const subject = isBalance
    ? `Remaining 50% balance invoice · ${input.invoice.title} (${input.invoice.invoice_number})`
    : `Invoice ${input.invoice.invoice_number} · ${input.invoice.title}`;

  const built = buildInvoiceEmail({
    heading: isBalance ? "Remaining 50% Balance Invoice" : "Studio Invoice",
    previewText: `${input.invoice.invoice_number} · ${moneyFromCents(dueAmount)} due · ${input.invoice.title}`,
    invoiceId: input.invoice.invoice_number,
    paymentDate: formatInvoiceDate(Date.now() / 1000),
    paymentStatus: isBalance
      ? "50% Balance Due"
      : isDeposit
        ? "50% Deposit Requested"
        : "Payment Requested (Full)",
    billedToName: input.invoice.client_name,
    billedToEmail: input.invoice.client_email,
    lineItems,
    subtotalCents: input.invoice.total_cents,
    amountPaidCents: input.invoice.amount_paid_cents,
    remainingBalanceCents: Math.max(0, input.invoice.total_cents - input.invoice.amount_paid_cents),
    sections,
    notes: [
      config.policy.deposit,
      config.policy.balance,
      `Sent from ${BRAND_NAME} (10kundergroundmix.com).`,
    ],
    subject,
  });

  try {
    const result = await sendEmail({
      to: input.invoice.client_email,
      subject: built.subject,
      text: built.text,
      html: built.html,
      idempotencyKey: input.idempotencyKey,
    });
    if (!result.ok) logError("custom-invoice-email", result.error);
    return { ok: result.ok, stubbed: Boolean(result.stubbed), error: result.ok ? null : result.error };
  } catch (err) {
    logError("custom-invoice-email", err);
    return { ok: false, stubbed: false, error: err instanceof Error ? err.message : "Email failed." };
  }
}

async function sendCustomInvoiceCancelledEmail(
  admin: SupabaseClient,
  invoice: CustomInvoiceRow,
  order: StudioOrderRow,
  reason: string,
) {
  const [links, config] = await Promise.all([orderLinks(admin, order), loadStudioConfig(admin)]);
  const intro = [
    `Invoice ${invoice.invoice_number} (${invoice.title}) has been cancelled by ${BRAND_NAME}.`,
    reason ? `Reason: ${reason}` : "",
    invoice.amount_paid_cents > 0 ? config.policy.deposit : "No payment is due on this invoice.",
  ].filter(Boolean);
  const rendered = renderEmailSections([
    {
      title: "Need a revised invoice?",
      lines: ["Reply to this email or view your booking history anytime."],
      buttons: [{ label: "View my bookings", url: links.profile, primary: true }],
    },
  ]);
  const subject = `Invoice cancelled · ${invoice.invoice_number}`;
  const built = buildBrandedEmail({
    subject,
    previewText: intro[0],
    bodyText: ["Invoice cancelled", "", ...intro, ...rendered.text].join("\n"),
    bodyHtml:
      `<p style="margin:0 0 1rem;font-size:22px;font-weight:700;line-height:1.3;color:#FFFFFF;">Invoice cancelled</p>` +
      intro.map((l) => `<p style="margin:0 0 0.75rem;line-height:1.6;color:#E5E7EB;">${escapeEmailHtml(l)}</p>`).join("") +
      rendered.html,
  });
  await sendEmail({
    to: invoice.client_email,
    subject,
    text: built.text,
    html: built.html,
    idempotencyKey: `custom-invoice-cancel-${invoice.id}`,
  }).catch((err) => logError("custom-invoice-cancel-email", err));
}

export async function createCustomInvoice(input: {
  admin: SupabaseClient;
  actor: AuditActor;
  request?: Request;
  data: CreateCustomInvoiceInput;
}): Promise<{ ok: true; invoice: CustomInvoiceView; emailSent: boolean; emailStubbed: boolean } | { ok: false; status: number; error: string }> {
  const clientName = input.data.clientName.trim().slice(0, 120);
  const clientEmail = input.data.clientEmail.trim().toLowerCase().slice(0, 200);
  const title = input.data.title.trim().slice(0, 160);
  const description = (input.data.description ?? "").trim().slice(0, 1000);
  const notes = (input.data.notes ?? "").trim().slice(0, 1500);
  const turnaroundNote = (input.data.turnaroundNote ?? "").trim().slice(0, 160);
  const dueDate = input.data.dueDate && DATE_RE.test(input.data.dueDate.trim()) ? input.data.dueDate.trim() : null;
  const serviceId = input.data.serviceId ? input.data.serviceId.trim().slice(0, 80) : null;
  const linkedBookingId = input.data.linkedBookingId ? input.data.linkedBookingId.trim() : null;
  const paymentMode = input.data.paymentMode === "full" ? "full" : "deposit";
  const totalCents = Math.round(Number(input.data.totalCents));

  if (clientName.length < 2) return { ok: false, status: 400, error: "Client name is required." };
  if (!isEmail(clientEmail)) return { ok: false, status: 400, error: "Valid client email is required." };
  if (title.length < 2) return { ok: false, status: 400, error: "Line item title is required." };
  if (!Number.isFinite(totalCents) || totalCents < (paymentMode === "deposit" ? 100 : 50) || totalCents > 10_000_000) {
    return {
      ok: false,
      status: 400,
      error: paymentMode === "deposit" ? "Total amount must be at least $1.00 for a 50% deposit." : "Total amount must be at least $0.50.",
    };
  }
  if (linkedBookingId) {
    if (!UUID_RE.test(linkedBookingId)) return { ok: false, status: 400, error: "Invalid linked booking ID." };
    const { data: existingBooking } = await input.admin.from("bookings").select("id").eq("id", linkedBookingId).maybeSingle();
    if (!existingBooking) return { ok: false, status: 404, error: "Linked booking not found." };
  }

  const stripe = getStripe();
  if (!stripe) return { ok: false, status: 503, error: "Stripe checkout is not configured yet." };

  const initialDueCents = packageDueTodayCents(totalCents, paymentMode);

  // Create dedicated booking + studio_orders record (never alters historical linked booking amounts).
  const { data: bookingRow, error: bookingErr } = await input.admin
    .from("bookings")
    .insert({
      user_id: null,
      client_name: clientName,
      client_email: clientEmail,
      project_title: title,
      package_id: serviceId || "custom-invoice",
      package_name: title,
      rush: false,
      payment_option: paymentMode,
      quoted_price_cents: totalCents,
      due_today_cents: initialDueCents,
      mix_notes: [description, notes].filter(Boolean).join("\n\n") || null,
      status: "Invoice Sent",
    })
    .select("id")
    .single();
  if (bookingErr || !bookingRow?.id) {
    return { ok: false, status: 500, error: bookingErr?.message || "Could not create invoice order record." };
  }

  const orderId = String(bookingRow.id);
  const invoiceNumber = `INV-${orderId.slice(0, 8).toUpperCase()}`;
  const rollback = async () => {
    await input.admin.from("bookings").delete().eq("id", orderId);
  };

  const lineItems: LineItem[] = [
    {
      label: description ? `${title} — ${description}` : title,
      amountCents: totalCents,
    },
  ];
  const invoiceNotes = [
    `Invoice: ${invoiceNumber}`,
    dueDate ? `Due date: ${formatDueDate(dueDate)}` : "",
    notes,
  ].filter(Boolean);

  const { data: orderData, error: orderErr } = await input.admin
    .from("studio_orders")
    .insert({
      order_id: orderId,
      user_id: null,
      client_name: clientName,
      client_email: clientEmail,
      project_title: title,
      package_id: serviceId || "custom-invoice",
      package_name: title,
      category: categoryForService(serviceId),
      payment_option: paymentMode,
      payment_status: "pending",
      line_items: lineItems,
      subtotal_cents: totalCents,
      discount_cents: 0,
      total_cents: totalCents,
      deposit_cents: initialDueCents,
      amount_paid_cents: 0,
      turnaround_label: turnaroundNote || null,
      revisions_label: null,
      revisions_included: 2,
      extra_revision_cents: 2500,
      invoice_notes: invoiceNotes,
      desired_date: dueDate,
      timezone: STUDIO_TZ,
      token_nonce: randomBytes(16).toString("hex"),
    })
    .select("*")
    .single();

  if (orderErr || !orderData) {
    await rollback();
    return { ok: false, status: 500, error: orderErr?.message || "Could not create studio order record." };
  }
  const order = orderData as StudioOrderRow;

  const { data: invoiceData, error: invErr } = await input.admin
    .from("studio_custom_invoices")
    .insert({
      invoice_number: invoiceNumber,
      order_id: orderId,
      linked_booking_id: linkedBookingId,
      user_id: null,
      client_name: clientName,
      client_email: clientEmail,
      service_id: serviceId,
      title,
      description,
      total_cents: totalCents,
      payment_mode: paymentMode,
      initial_due_cents: initialDueCents,
      amount_paid_cents: 0,
      status: "sent",
      notes,
      due_date: dueDate,
      turnaround_note: turnaroundNote,
      created_by: input.actor.id ?? null,
    })
    .select("*")
    .single();

  if (invErr || !invoiceData) {
    await rollback();
    return { ok: false, status: 500, error: invErr?.message || "Could not save custom invoice." };
  }
  let invoice = invoiceData as CustomInvoiceRow;

  let checkout: { id: string; url: string; expiresAt: string };
  try {
    const token = await orderToken(input.admin, order);
    checkout = await createInitialStripeCheckout({ stripe, invoice, token, attempt: 0 });
  } catch (err) {
    await rollback();
    const mapped = mapStripeError(err, "custom-invoice-create");
    return { ok: false, status: mapped.status, error: mapped.error };
  }

  const now = new Date().toISOString();
  const { data: savedInvoice } = await input.admin
    .from("studio_custom_invoices")
    .update({
      checkout_session_id: checkout.id,
      checkout_url: checkout.url,
      checkout_expires_at: checkout.expiresAt,
      updated_at: now,
    })
    .eq("id", invoice.id)
    .select("*")
    .single();
  if (savedInvoice) invoice = savedInvoice as CustomInvoiceRow;

  await updateOrder(input.admin, orderId, { checkout_session_id: checkout.id });

  const mail = await sendCustomInvoiceEmail({
    admin: input.admin,
    invoice,
    order,
    payUrl: checkout.url,
    mode: "initial",
    idempotencyKey: `custom-invoice-send-${invoice.id}-0`,
  });

  await writeAuditLog({
    actor: input.actor,
    action: "custom_invoice.create",
    targetType: "custom_invoice",
    targetId: invoice.id,
    after: {
      invoiceNumber: invoice.invoice_number,
      orderId,
      linkedBookingId,
      clientEmail,
      title,
      totalCents,
      paymentMode,
      initialDueCents,
      emailSent: mail.ok,
    },
    request: input.request,
  });

  return {
    ok: true,
    invoice: await toCustomInvoiceView(input.admin, invoice, order),
    emailSent: mail.ok,
    emailStubbed: mail.stubbed,
  };
}

export async function resendCustomInvoice(input: {
  admin: SupabaseClient;
  actor: AuditActor;
  request?: Request;
  invoiceId: string;
}): Promise<{ ok: true; invoice: CustomInvoiceView; emailSent: boolean; emailStubbed: boolean } | { ok: false; status: number; error: string }> {
  const invoice = await getCustomInvoice(input.admin, input.invoiceId);
  if (!invoice) return { ok: false, status: 404, error: "Custom invoice not found." };
  if (invoice.status === "paid_in_full" || invoice.status === "cancelled") {
    return { ok: false, status: 409, error: `Cannot resend an invoice that is ${invoice.status.replace(/_/g, " ")}.` };
  }
  const order = await getOrder(input.admin, invoice.order_id);
  if (!order) return { ok: false, status: 404, error: "Associated studio order not found." };

  const stripe = getStripe();
  if (!stripe) return { ok: false, status: 503, error: "Stripe checkout is not configured yet." };

  const token = await orderToken(input.admin, order);
  const nextCount = invoice.resend_count + 1;
  const now = new Date().toISOString();

  if (invoice.status === "sent") {
    await expireStripeSessionSafe(stripe, invoice.checkout_session_id);
    let checkout: { id: string; url: string; expiresAt: string };
    try {
      checkout = await createInitialStripeCheckout({ stripe, invoice, token, attempt: nextCount });
    } catch (err) {
      const mapped = mapStripeError(err, "custom-invoice-resend");
      return { ok: false, status: mapped.status, error: mapped.error };
    }
    const { data: updated, error } = await input.admin
      .from("studio_custom_invoices")
      .update({
        checkout_session_id: checkout.id,
        checkout_url: checkout.url,
        checkout_expires_at: checkout.expiresAt,
        last_sent_at: now,
        resend_count: nextCount,
        updated_at: now,
      })
      .eq("id", invoice.id)
      .eq("status", "sent")
      .select("*")
      .single();
    if (error || !updated) return { ok: false, status: 409, error: "Invoice status changed while resending. Refresh and try again." };

    const fresh = updated as CustomInvoiceRow;
    await updateOrder(input.admin, order.order_id, { checkout_session_id: checkout.id }, { payment_status: "pending" });

    const mail = await sendCustomInvoiceEmail({
      admin: input.admin,
      invoice: fresh,
      order,
      payUrl: checkout.url,
      mode: "initial",
      idempotencyKey: `custom-invoice-send-${invoice.id}-${nextCount}`,
    });

    await writeAuditLog({
      actor: input.actor,
      action: "custom_invoice.resend",
      targetType: "custom_invoice",
      targetId: invoice.id,
      after: { resendCount: nextCount, checkoutSessionId: checkout.id, emailSent: mail.ok },
      request: input.request,
    });

    return {
      ok: true,
      invoice: await toCustomInvoiceView(input.admin, fresh, order),
      emailSent: mail.ok,
      emailStubbed: mail.stubbed,
    };
  }

  // status === "deposit_paid": send/refresh remaining 50% balance Checkout link
  await expireStripeSessionSafe(stripe, invoice.balance_session_id);
  let balCheckout: { id: string; url: string; expiresAt: string };
  try {
    balCheckout = await createBalanceStripeCheckoutForInvoice({ stripe, invoice, token, attempt: nextCount });
  } catch (err) {
    const mapped = mapStripeError(err, "custom-invoice-balance-resend");
    return { ok: false, status: mapped.status, error: mapped.error };
  }
  const { data: updated, error } = await input.admin
    .from("studio_custom_invoices")
    .update({
      balance_session_id: balCheckout.id,
      balance_checkout_url: balCheckout.url,
      balance_expires_at: balCheckout.expiresAt,
      last_sent_at: now,
      resend_count: nextCount,
      updated_at: now,
    })
    .eq("id", invoice.id)
    .eq("status", "deposit_paid")
    .select("*")
    .single();
  if (error || !updated) return { ok: false, status: 409, error: "Invoice status changed while creating balance link. Refresh and try again." };

  const fresh = updated as CustomInvoiceRow;
  await updateOrder(
    input.admin,
    order.order_id,
    { balance_session_id: balCheckout.id, balance_link_sent_at: now },
    { payment_status: "deposit_paid" },
  );

  const mail = await sendCustomInvoiceEmail({
    admin: input.admin,
    invoice: fresh,
    order,
    payUrl: balCheckout.url,
    mode: "balance",
    idempotencyKey: `custom-invoice-balance-${invoice.id}-${nextCount}`,
  });

  await writeAuditLog({
    actor: input.actor,
    action: "custom_invoice.resend_balance",
    targetType: "custom_invoice",
    targetId: invoice.id,
    after: { resendCount: nextCount, balanceSessionId: balCheckout.id, emailSent: mail.ok },
    request: input.request,
  });

  return {
    ok: true,
    invoice: await toCustomInvoiceView(input.admin, fresh, order),
    emailSent: mail.ok,
    emailStubbed: mail.stubbed,
  };
}

export async function cancelCustomInvoice(input: {
  admin: SupabaseClient;
  actor: AuditActor;
  request?: Request;
  invoiceId: string;
  reason?: string;
}): Promise<{ ok: true; invoice: CustomInvoiceView } | { ok: false; status: number; error: string }> {
  const invoice = await getCustomInvoice(input.admin, input.invoiceId);
  if (!invoice) return { ok: false, status: 404, error: "Custom invoice not found." };
  if (invoice.status === "paid_in_full") {
    return { ok: false, status: 409, error: "Paid-in-full invoices cannot be cancelled." };
  }
  if (invoice.status === "cancelled") {
    return { ok: false, status: 409, error: "This invoice is already cancelled." };
  }

  const reason = (input.reason ?? "").trim().slice(0, 400);
  const stripe = getStripe();
  if (stripe) {
    await expireStripeSessionSafe(stripe, invoice.checkout_session_id);
    await expireStripeSessionSafe(stripe, invoice.balance_session_id);
  }

  const now = new Date().toISOString();
  const { data: updated, error } = await input.admin
    .from("studio_custom_invoices")
    .update({
      status: "cancelled",
      cancelled_at: now,
      cancel_reason: reason,
      updated_at: now,
    })
    .eq("id", invoice.id)
    .in("status", ["sent", "deposit_paid"])
    .select("*")
    .single();
  if (error || !updated) return { ok: false, status: 409, error: "Invoice could not be cancelled (status changed)." };

  const fresh = updated as CustomInvoiceRow;
  const order = await updateOrder(input.admin, invoice.order_id, {
    payment_status: "cancelled",
    cancelled_at: now,
    cancel_reason: reason || "Invoice cancelled by studio.",
  });
  await input.admin.from("bookings").update({ status: "Cancelled" }).eq("id", invoice.order_id);

  if (order) {
    await sendCustomInvoiceCancelledEmail(input.admin, fresh, order, reason);
  }

  await writeAuditLog({
    actor: input.actor,
    action: "custom_invoice.cancel",
    targetType: "custom_invoice",
    targetId: invoice.id,
    before: { status: invoice.status },
    after: { status: "cancelled", reason },
    request: input.request,
  });

  return { ok: true, invoice: await toCustomInvoiceView(input.admin, fresh, order) };
}

/** Client-side checkout launcher: reuses open Stripe Checkout session or mints a fresh one if 24h expired. */
export async function ensureClientCustomInvoiceCheckout(
  admin: SupabaseClient,
  order: StudioOrderRow,
  token: string | null,
): Promise<{ ok: true; url: string } | { ok: false; status: number; error: string }> {
  const invoice = await getCustomInvoiceByOrderId(admin, order.order_id);
  if (!invoice) return { ok: false, status: 404, error: "No payable invoice found for this order." };
  if (invoice.status !== "sent" || order.payment_status !== "pending") {
    return { ok: false, status: 409, error: "This invoice is no longer awaiting initial payment." };
  }
  const stripe = getStripe();
  if (!stripe) return { ok: false, status: 503, error: "Card checkout is not configured yet." };

  if (invoice.checkout_session_id) {
    const existing = await stripe.checkout.sessions.retrieve(invoice.checkout_session_id).catch(() => null);
    if (existing?.status === "open" && existing.url && existing.amount_total === invoice.initial_due_cents) {
      return { ok: true, url: existing.url };
    }
    if (existing?.status === "complete") {
      return { ok: false, status: 409, error: "Your payment is processing. Refresh in a moment." };
    }
  }

  try {
    const signed = token || (await orderToken(admin, order));
    const nextAttempt = invoice.resend_count + 1;
    const checkout = await createInitialStripeCheckout({ stripe, invoice, token: signed, attempt: nextAttempt });
    const now = new Date().toISOString();
    await admin
      .from("studio_custom_invoices")
      .update({
        checkout_session_id: checkout.id,
        checkout_url: checkout.url,
        checkout_expires_at: checkout.expiresAt,
        resend_count: nextAttempt,
        updated_at: now,
      })
      .eq("id", invoice.id)
      .eq("status", "sent");
    await updateOrder(admin, order.order_id, { checkout_session_id: checkout.id }, { payment_status: "pending" });
    return { ok: true, url: checkout.url };
  } catch (err) {
    const mapped = mapStripeError(err, "custom-invoice-client-pay");
    return { ok: false, status: mapped.status, error: mapped.error };
  }
}

/** Webhook fulfillment for initial custom invoice payment (deposit or pay in full). */
export async function fulfillCustomInvoicePayment(
  admin: SupabaseClient,
  session: Stripe.Checkout.Session,
  receiptUrl: string | null,
) {
  const orderId = session.metadata?.bookingId || "";
  const invoiceId = session.metadata?.invoiceId || "";
  const paidCents = session.amount_total ?? 0;

  const invoice = (invoiceId ? await getCustomInvoice(admin, invoiceId) : null) ?? (orderId ? await getCustomInvoiceByOrderId(admin, orderId) : null);
  if (!invoice) {
    await sendStudioOwnerAlert({
      subject: `[ACTION NEEDED] Custom invoice payment not matched — ${session.id}`,
      lines: [`Amount: ${moneyFromCents(paidCents)}`, `Session: ${session.id}`, `Invoice ID: ${invoiceId || "—"}`],
      idempotencyKey: `custom-inv-missing-${session.id}`,
    });
    return;
  }

  if (invoice.status === "cancelled") {
    await sendStudioOwnerAlert({
      subject: `[ACTION NEEDED] Payment received for cancelled invoice ${invoice.invoice_number}`,
      lines: [
        `${moneyFromCents(paidCents)} was paid after invoice ${invoice.invoice_number} (${invoice.title}) was cancelled.`,
        `Client: ${invoice.client_name} <${invoice.client_email}>`,
        `Stripe session: ${session.id}`,
      ],
      idempotencyKey: `custom-inv-late-${session.id}`,
    });
    return;
  }

  if (invoice.status !== "sent") {
    // Already fulfilled (idempotent)
    return;
  }

  if (paidCents !== invoice.initial_due_cents || (session.currency && session.currency !== "usd")) {
    await sendStudioOwnerAlert({
      subject: `[ACTION NEEDED] Custom invoice amount mismatch — ${invoice.invoice_number}`,
      lines: [
        `Paid ${moneyFromCents(paidCents)}, expected ${moneyFromCents(invoice.initial_due_cents)}.`,
        `Stripe session: ${session.id}`,
      ],
      idempotencyKey: `custom-inv-mismatch-${session.id}`,
    });
    return;
  }

  const studio = await confirmStudioOrder(admin, invoice.order_id, {
    paidCents,
    sessionId: session.id,
    receiptUrl,
    notes: [
      `Custom invoice: ${invoice.invoice_number}`,
      invoice.turnaround_note ? `Turnaround: ${invoice.turnaround_note}` : "",
    ].filter(Boolean),
  });
  if (!studio.transitioned) return;

  const now = new Date().toISOString();
  const full = invoice.payment_mode === "full" || paidCents >= invoice.total_cents;
  const { data: updatedInv } = await admin
    .from("studio_custom_invoices")
    .update({
      status: full ? "paid_in_full" : "deposit_paid",
      amount_paid_cents: paidCents,
      deposit_paid_at: full ? invoice.deposit_paid_at : now,
      paid_in_full_at: full ? now : null,
      checkout_session_id: session.id,
      receipt_url: receiptUrl,
      updated_at: now,
    })
    .eq("id", invoice.id)
    .eq("status", "sent")
    .select("*")
    .maybeSingle();

  await admin.from("bookings").update({ status: "In Progress" }).eq("id", invoice.order_id);

  if (updatedInv && studio.order) {
    const links = await orderLinks(admin, studio.order);
    const remaining = balanceCents(studio.order);
    await sendStudioOwnerAlert({
      subject: full
        ? `[CUSTOM INVOICE PAID IN FULL] ${invoice.invoice_number} — ${invoice.title}`
        : `[CUSTOM INVOICE 50% DEPOSIT PAID] ${invoice.invoice_number} — ${invoice.title}`,
      replyTo: invoice.client_email,
      idempotencyKey: `custom-inv-owner-paid-${invoice.id}`,
      lines: [
        `Invoice: ${invoice.invoice_number}`,
        `Client: ${invoice.client_name} <${invoice.client_email}>`,
        `Item: ${invoice.title}`,
        `Paid today: ${moneyFromCents(paidCents)} of ${moneyFromCents(invoice.total_cents)}`,
        remaining > 0 ? `Remaining 50% balance: ${moneyFromCents(remaining)}` : "Paid in full.",
        invoice.linked_booking_id ? `Linked booking: ${invoice.linked_booking_id}` : null,
        `Open in admin: ${links.admin}`,
      ],
    });
  }
}

/** Called from fulfillBalancePayment when the remaining 50% balance is paid. */
export async function syncCustomInvoiceBalancePaid(
  admin: SupabaseClient,
  orderId: string,
  totalPaidCents: number,
  paidInFullAt: string,
  sessionId: string,
  receiptUrl: string | null,
) {
  await admin
    .from("studio_custom_invoices")
    .update({
      status: "paid_in_full",
      amount_paid_cents: totalPaidCents,
      paid_in_full_at: paidInFullAt,
      balance_session_id: sessionId,
      balance_receipt_url: receiptUrl,
      updated_at: new Date().toISOString(),
    })
    .eq("order_id", orderId)
    .eq("status", "deposit_paid");
}
