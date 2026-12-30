"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "@/lib/format";
import { errorText, studioFetch, usd } from "@/lib/studio/client";
import type { StudioPolicy } from "@/lib/studio/config";
import type { OrderView } from "@/lib/studio/types";
import { useAuth } from "@/components/auth-provider";
import { BookingFilesForm } from "@/components/booking-files-form";
import { Delivery, isActiveOrder, PayInvoiceButton, ReceiptLines, SessionInfo, workStatus } from "@/components/studio/order-parts";
import { PaymentBadge, PolicyNote, smallButton } from "@/components/studio/shared";
import { Banner, ghostButton, primaryButton } from "@/components/ui";

type Loaded = { order: OrderView; policy: StudioPolicy; signedIn: boolean; owned: boolean };

export const panel = "rounded-2xl border border-white/10 bg-black/45 p-4 backdrop-blur-xl sm:p-6";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={panel}>
      <h2 className="mb-3 font-display text-lg font-semibold text-white">{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cx("flex justify-between gap-4 py-1 text-sm", strong ? "font-semibold text-white" : "text-[#CBD5E1]")}>
      <dt className="min-w-0 break-words">{label}</dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  );
}

export function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const token = params.get("t");
  const checkout = params.get("checkout") === "success";
  const balance = params.get("balance");
  const pay = params.get("pay") === "1";
  const { user, loading, openAuth } = useAuth();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const scrolled = useRef(false);
  const userId = user?.id ?? "";

  useEffect(() => {
    if (loading) return;
    let active = true;
    studioFetch<Loaded>(`/api/studio/orders/${encodeURIComponent(id)}`, { token })
      .then((next) => {
        if (!active) return;
        setData(next);
        setError("");
      })
      .catch((err) => active && setError(errorText(err)));
    return () => {
      active = false;
    };
  }, [id, token, userId, loading, tick]);

  const status = data?.order.paymentStatus;
  const waiting = (checkout && status === "pending") || (balance === "success" && status === "deposit_paid");
  const polling = waiting && tick < 20;

  useEffect(() => {
    if (!polling) return;
    const timer = setTimeout(() => setTick((n) => n + 1), 3000);
    return () => clearTimeout(timer);
  }, [polling, tick]);

  useEffect(() => {
    if (!pay || scrolled.current || status !== "deposit_paid") return;
    scrolled.current = true;
    document.getElementById("pay")?.scrollIntoView({ block: "center" });
  }, [pay, status]);

  if (!data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        {error ? (
          <div className={cx(panel, "space-y-4")}>
            <h1 className="font-display text-2xl font-semibold text-white">Booking unavailable</h1>
            <p className="text-sm text-[#CBD5E1]">{error}</p>
            <div className="flex flex-wrap gap-3">
              {!user ? <button type="button" className={primaryButton} onClick={() => openAuth("signin")}>Sign in</button> : null}
              <Link href="/bookings" className={ghostButton}>My bookings</Link>
            </div>
          </div>
        ) : (
          <p className="text-sm text-[#CBD5E1]" role="status">Loading your booking…</p>
        )}
      </div>
    );
  }

  const { order, policy } = data;
  const active = isActiveOrder(order);
  const update = (next: OrderView) => setData((d) => (d ? { ...d, order: next } : d));
  const files = (
    <BookingFilesForm bookingId={order.id} token={token} defaultEmail={order.clientEmail} defaultProject={order.projectTitle} podcast={order.category === "podcast"} />
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:py-12">
      <header>
        <Link href="/bookings" className="text-sm text-[#CBD5E1] hover:text-white">← My bookings</Link>
        <p className="mt-4 text-xs font-semibold tracking-[0.18em] text-[#FF8FA3] uppercase">
          {checkout && active ? "Booking confirmed" : "Studio booking"}
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight break-words text-white">{order.projectTitle}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[#CBD5E1]">
          <span>{order.packageName}</span>
          <PaymentBadge status={order.paymentStatus} />
          {active && order.status ? <span className="text-[#A1A1AA]">· {workStatus(order.status)}</span> : null}
        </div>
      </header>

      {waiting ? (
        <Banner tone="ok">
          {polling ? "Confirming your payment. This page updates automatically." : "Your payment is still processing. Refresh in a minute, or check your email for confirmation."}
        </Banner>
      ) : null}
      {waiting && !polling ? <button type="button" className={smallButton} onClick={() => setTick((n) => n + 1)}>Refresh</button> : null}
      {checkout && active ? <Banner tone="ok">You&apos;re booked. A confirmation is on its way to {order.clientEmail}.</Banner> : null}
      {balance === "success" && status === "paid_in_full" ? <Banner tone="ok">Balance paid. Your final files are unlocked.</Banner> : null}
      {balance === "cancel" && status === "deposit_paid" ? <Banner tone="error">Balance checkout was cancelled. You can pay whenever you&apos;re ready.</Banner> : null}
      {status === "pending" && !waiting ? (
        order.customInvoice?.status === "sent" ? (
          <Section title={`Custom Invoice · ${order.customInvoice.invoiceNumber}`}>
            <div className="space-y-3 text-sm text-[#CBD5E1]">
              {order.customInvoice.description ? <p className="text-white">{order.customInvoice.description}</p> : null}
              {order.customInvoice.notes ? <p className="whitespace-pre-wrap">{order.customInvoice.notes}</p> : null}
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#A1A1AA]">
                {order.customInvoice.dueDate ? <span>Due date: {order.customInvoice.dueDate}</span> : null}
                {order.customInvoice.turnaroundNote ? <span>Turnaround: {order.customInvoice.turnaroundNote}</span> : null}
              </div>
              <PolicyNote policy={policy} />
              <div className="pt-1">
                <PayInvoiceButton order={order} token={token} />
              </div>
            </div>
          </Section>
        ) : (
          <Banner tone="error">
            This booking hasn&apos;t been paid. <Link href="/book" className="underline">Start a new booking</Link>
          </Banner>
        )
      ) : null}
      {status === "cancelled" ? <Banner tone="error">This booking was cancelled.{order.cancelReason ? ` Reason: ${order.cancelReason}` : ""}</Banner> : null}

      {active && (order.preview || order.final || status === "deposit_paid" && (pay || order.group === "action")) ? (
        <Section title="Delivery">
          <Delivery order={order} token={token} policy={policy} onChange={update} highlightPay={pay} showPay={balance !== "success"} />
        </Section>
      ) : null}

      {active && (order.sessionStart || order.desiredDate || order.meetingNeeded || order.scheduleConflict) ? (
        <Section title="Session">
          <SessionInfo order={order} />
        </Section>
      ) : null}

      {active && checkout ? files : null}

      {active && !(order.preview || order.final || status === "deposit_paid" && (pay || order.group === "action")) ? (
        <Section title="Delivery">
          <Delivery order={order} token={token} policy={policy} onChange={update} showPay={balance !== "success"} />
        </Section>
      ) : null}

      {active && !checkout ? (
        <details className={panel}>
          <summary className="cursor-pointer font-display text-lg font-semibold text-white">Send or update project files</summary>
          {files}
        </details>
      ) : null}

      <Section title="Invoice">
        <dl>
          {order.lineItems.map((item, i) => <Row key={i} label={item.label} value={usd(item.amountCents)} />)}
          {order.discountCents > 0 ? <Row label={`Discount${order.promoCode ? ` (${order.promoCode})` : ""}`} value={`−${usd(order.discountCents)}`} /> : null}
          <div className="mt-2 border-t border-white/10 pt-2">
            <Row label="Total" value={usd(order.totalCents)} strong />
            <Row label="Paid" value={usd(order.paidCents)} />
            <Row label="Balance due" value={usd(order.balanceCents)} strong />
          </div>
        </dl>
        <div className="mt-3 flex flex-wrap gap-2">
          {order.receiptUrl ? <a href={order.receiptUrl} target="_blank" rel="noopener noreferrer" className={smallButton}>Stripe receipt</a> : null}
          {order.balanceReceiptUrl ? <a href={order.balanceReceiptUrl} target="_blank" rel="noopener noreferrer" className={smallButton}>Balance receipt</a> : null}
        </div>
        {order.turnaround || order.revisionsLabel ? (
          <dl className="mt-3">
            {order.turnaround ? <Row label={order.category === "podcast" ? "Podcast turnaround" : "Turnaround"} value={order.turnaround} /> : null}
            {order.revisionsLabel ? <Row label="Revisions" value={order.revisionsLabel} /> : null}
          </dl>
        ) : null}
        <PolicyNote policy={policy} className="mt-4" />
      </Section>

      {order.agreement ? (
        <Section title="Service agreement">
          <ReceiptLines receipt={order.agreement} />
        </Section>
      ) : null}

      {!data.signedIn && !user ? (
        <section className={panel}>
          <h2 className="font-display text-lg font-semibold text-white">Keep all your bookings in one place</h2>
          <p className="mt-1 text-sm leading-6 text-[#CBD5E1]">
            Create a free profile with {order.clientEmail} and confirm your email. This booking will show up there automatically. Your email link keeps working either way.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" className={primaryButton} onClick={() => openAuth("signup")}>Create a profile</button>
            <button type="button" className={ghostButton} onClick={() => openAuth("signin")}>Sign in</button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
