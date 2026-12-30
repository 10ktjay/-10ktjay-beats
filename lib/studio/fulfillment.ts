import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { isPodcastPackageId } from "@/lib/podcast";
import { updatePodcastBookingDetail } from "@/lib/podcast-server";
import { moneyFromCents } from "@/lib/owner-notify";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import { getStripe, mapStripeError, truncateStripeMeta } from "@/lib/stripe";
import { syncCustomInvoiceBalancePaid } from "@/lib/studio/custom-invoices";
import { sendBalancePaidEmail, sendConfirmationEmail, sendStudioOwnerAlert } from "@/lib/studio/emails";
import { balanceCents, getOrder, orderLinks, orderPath, orderToken, updateOrder } from "@/lib/studio/orders";
import { confirmSlot, releaseSlot } from "@/lib/studio/server-calendar";
import type { StudioOrderRow } from "@/lib/studio/types";

/** Idempotent: only the transition out of `pending` sends the confirmation. */
export async function confirmStudioOrder(
  admin: SupabaseClient,
  orderId: string,
  input: { paidCents: number; sessionId: string | null; receiptUrl: string | null; notes?: string[] },
): Promise<{ order: StudioOrderRow | null; transitioned: boolean }> {
  const order = await getOrder(admin, orderId);
  if (!order) return { order: null, transitioned: false };
  if (order.payment_status !== "pending") {
    if (order.payment_status === "cancelled" && !order.paid_at && input.paidCents > 0) {
      await sendStudioOwnerAlert({
        subject: `[ACTION NEEDED] Payment received for cancelled booking — ${order.project_title}`,
        lines: [`${moneyFromCents(input.paidCents)} was paid after this booking was cancelled.`, `Stripe session: ${input.sessionId}`],
        idempotencyKey: `studio-late-${input.sessionId}`,
      });
    }
    return { order, transitioned: false };
  }
  if (input.paidCents !== order.deposit_cents && !(order.deposit_cents < 50 && input.paidCents === 0)) {
    throw new Error(`Booking ${orderId} paid ${input.paidCents}, expected ${order.deposit_cents}`);
  }

  const now = new Date().toISOString();
  const full = order.payment_option === "full" || input.paidCents >= order.total_cents || order.deposit_cents < 50;
  let updated = await updateOrder(
    admin,
    orderId,
    {
      payment_status: full ? "paid_in_full" : "deposit_paid",
      amount_paid_cents: input.paidCents,
      paid_at: now,
      paid_in_full_at: full ? now : null,
      checkout_session_id: input.sessionId ?? order.checkout_session_id,
      receipt_url: input.receiptUrl,
    },
    { payment_status: "pending" },
  );
  if (!updated) return { order: await getOrder(admin, orderId), transitioned: false };

  if (updated.session_start && updated.session_end) {
    const result = await confirmSlot(admin, orderId, updated.session_start, updated.session_end);
    if (result !== "ok") {
      const links = await orderLinks(admin, updated);
      await sendStudioOwnerAlert({
        subject: `[ACTION NEEDED] Reschedule needed — ${updated.project_title}`,
        replyTo: updated.client_email,
        lines: [
          `${updated.client_name} paid, but the selected time (${updated.session_start}) could not be reserved.`,
          `Pick a new time in admin: ${links.admin}`,
        ],
      });
      updated = (await updateOrder(admin, orderId, { session_start: null, session_end: null, schedule_conflict: true })) ?? updated;
    }
  }
  await sendConfirmationEmail(admin, updated, input.notes);
  return { order: updated, transitioned: true };
}

export async function abandonStudioCheckout(admin: SupabaseClient, orderId: string) {
  const order = await getOrder(admin, orderId).catch(() => null);
  if (order?.payment_status === "pending") await releaseSlot(admin, orderId, true);
}

export async function createBalanceCheckout(admin: SupabaseClient, order: StudioOrderRow, token: string | null) {
  const amount = balanceCents(order);
  if (order.payment_status !== "deposit_paid" || amount <= 0) {
    return { ok: false as const, status: 409, error: "There is no balance due on this booking." };
  }
  if (amount < 50) return { ok: false as const, status: 409, error: "This balance is too small to charge online. Contact the studio." };
  const stripe = getStripe();
  if (!stripe) return { ok: false as const, status: 503, error: "Card checkout is not configured yet." };
  try {
    if (order.balance_session_id) {
      const existing = await stripe.checkout.sessions.retrieve(order.balance_session_id).catch(() => null);
      if (existing?.status === "open" && existing.url && existing.amount_total === amount) {
        return { ok: true as const, url: existing.url };
      }
      if (existing?.status === "complete") {
        return { ok: false as const, status: 409, error: "Your balance payment is processing. Refresh in a moment." };
      }
    }
    const site = getConfiguredSiteUrl();
    const metadata = {
      kind: "booking_balance",
      bookingId: order.order_id,
      balanceCents: String(amount),
      email: truncateStripeMeta(order.client_email, 120),
      projectTitle: truncateStripeMeta(order.project_title, 200),
    };
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: amount,
              product_data: {
                name: truncateStripeMeta(`${order.package_name} · Remaining 50% Balance`, 120),
                description: truncateStripeMeta(order.project_title || "Studio booking", 200),
              },
            },
          },
        ],
        success_url: `${site}${orderPath(order.order_id, token, { balance: "success" })}`,
        cancel_url: `${site}${orderPath(order.order_id, token, { balance: "cancel" })}`,
        customer_email: order.client_email,
        client_reference_id: order.order_id,
        metadata,
        payment_intent_data: { metadata },
      },
      { idempotencyKey: `balance-${order.order_id}-${amount}-${order.balance_session_id ?? "first"}-${token ? "t" : "u"}` },
    );
    if (!session.url) return { ok: false as const, status: 502, error: "Stripe did not return a checkout URL." };
    await updateOrder(admin, order.order_id, { balance_session_id: session.id }, { payment_status: "deposit_paid" });
    return { ok: true as const, url: session.url };
  } catch (err) {
    const mapped = mapStripeError(err, "booking-balance");
    return { ok: false as const, status: mapped.status, error: mapped.error };
  }
}

export async function fulfillBalancePayment(admin: SupabaseClient, session: Stripe.Checkout.Session, receiptUrl: string | null) {
  const orderId = session.metadata?.bookingId || "";
  const order = await getOrder(admin, orderId);
  const paid = session.amount_total ?? 0;
  const alert = (why: string) =>
    sendStudioOwnerAlert({
      subject: `[ACTION NEEDED] Balance payment not applied — ${order?.project_title ?? orderId}`,
      lines: [why, `Amount: ${moneyFromCents(paid)}`, `Stripe session: ${session.id}`, `Booking: ${orderId}`],
      idempotencyKey: `studio-balance-issue-${session.id}`,
    });

  if (!order) {
    await alert("No booking matches this balance payment.");
    return;
  }
  if (order.payment_status === "paid_in_full") {
    if (order.balance_session_id !== session.id) await alert("This booking was already paid in full. A duplicate payment may need a refund.");
    return;
  }
  const expected = balanceCents(order);
  if (order.payment_status !== "deposit_paid") {
    await alert(`Booking status is ${order.payment_status}.`);
    return;
  }
  if (paid !== expected || Number(session.metadata?.balanceCents) !== expected || (session.currency && session.currency !== "usd")) {
    await alert(`Expected ${moneyFromCents(expected)}. Final files stay locked.`);
    return;
  }

  const updated = await updateOrder(
    admin,
    orderId,
    {
      payment_status: "paid_in_full",
      amount_paid_cents: order.amount_paid_cents + paid,
      paid_in_full_at: new Date().toISOString(),
      balance_session_id: session.id,
      balance_receipt_url: receiptUrl,
    },
    { payment_status: "deposit_paid" },
  );
  if (!updated) return;
  if (updated.paid_in_full_at) {
    await syncCustomInvoiceBalancePaid(
      admin,
      orderId,
      updated.amount_paid_cents,
      updated.paid_in_full_at,
      session.id,
      receiptUrl,
    );
  }
  if (isPodcastPackageId(updated.package_id)) {
    await updatePodcastBookingDetail(admin, orderId, { amount_paid_cents: updated.amount_paid_cents });
  }
  const links = await orderLinks(admin, updated);
  await sendStudioOwnerAlert({
    subject: `[FINAL BALANCE PAID] ${updated.package_name} — ${updated.project_title}`,
    replyTo: updated.client_email,
    idempotencyKey: `studio-balance-owner-${orderId}`,
    lines: [
      `Final balance paid · ${moneyFromCents(paid)}`,
      `Order total: ${moneyFromCents(updated.total_cents)} (paid in full)`,
      `Client: ${updated.client_name} <${updated.client_email}>`,
      `Project: ${updated.project_title}`,
      updated.final_file_key ? "Final files are now unlocked for the client." : "No final file is uploaded yet. Upload it in admin.",
      `Open in admin: ${links.admin}`,
    ],
  });
  await sendBalancePaidEmail(admin, updated, paid);
}

export async function confirmationPath(admin: SupabaseClient, order: StudioOrderRow) {
  return orderPath(order.order_id, await orderToken(admin, order), { checkout: "success" });
}
