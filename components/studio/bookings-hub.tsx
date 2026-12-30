"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { cx } from "@/lib/format";
import { errorText, studioFetch, usd } from "@/lib/studio/client";
import { MEETING_PLATFORMS, PREVIEW_READY_COPY, type StudioPolicy } from "@/lib/studio/config";
import type { ClientPrefs, HubData, OrderGroup, OrderView } from "@/lib/studio/types";
import { useAuth } from "@/components/auth-provider";
import { useHydrated } from "@/components/studio/use-studio-config";
import { Delivery, FinalFiles, isActiveOrder, PayBalanceButton, PayInvoiceButton, ReceiptLines, SessionInfo, shortDate, workStatus } from "@/components/studio/order-parts";
import { PaymentBadge, smallButton } from "@/components/studio/shared";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";

const GROUPS: Array<[OrderGroup, string]> = [
  ["action", "Needs your attention"],
  ["active", "In progress"],
  ["completed", "Completed"],
  ["pending", "Awaiting payment"],
  ["cancelled", "Cancelled"],
];

const card = "rounded-2xl border border-white/10 bg-black/45 p-4 backdrop-blur-xl sm:p-5";

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-xl font-semibold text-white">{title}</h2>
      {children}
    </section>
  );
}

function OrderCard({ order, policy, onChange }: { order: OrderView; policy: StudioPolicy; onChange: (o: OrderView) => void }) {
  const [open, setOpen] = useState(false);
  const active = isActiveOrder(order);
  const openNotes = order.notes.filter((n) => n.submitted && !n.resolved).length;
  const hasReview = active && Boolean(order.preview || order.notes.length);
  return (
    <article className={cx(card, "space-y-3")} data-order={order.id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold break-words text-white">
            <Link href={`/bookings/${order.id}`} className="hover:underline">{order.projectTitle}</Link>
          </h3>
          <p className="text-sm text-[#CBD5E1]">
            {order.packageName} · {shortDate(order.createdAt)}
            {active && order.status ? ` · ${workStatus(order.status)}` : ""}
          </p>
        </div>
        <PaymentBadge status={order.paymentStatus} />
      </div>
      <p className="text-sm text-[#CBD5E1]">
        Total {usd(order.totalCents)} · Paid {usd(order.paidCents)}
        {order.balanceCents > 0 ? ` · Balance ${usd(order.balanceCents)}` : ""}
        {order.customInvoice ? ` · ${order.customInvoice.invoiceNumber}` : ""}
      </p>
      {order.customInvoice?.dueDate ? (
        <p className="text-xs text-[#A1A1AA]">
          Due date: {order.customInvoice.dueDate}
          {order.customInvoice.turnaroundNote ? ` · ${order.customInvoice.turnaroundNote}` : ""}
        </p>
      ) : order.customInvoice?.turnaroundNote ? (
        <p className="text-xs text-[#A1A1AA]">Turnaround: {order.customInvoice.turnaroundNote}</p>
      ) : null}
      {order.cancelReason ? <p className="text-sm text-[#A1A1AA]">Reason: {order.cancelReason}</p> : null}
      {order.preview && order.paymentStatus === "deposit_paid" ? <p className="text-sm font-semibold text-white">{PREVIEW_READY_COPY}</p> : null}
      {active && (order.sessionStart || order.scheduleConflict || order.meetingNeeded) ? <SessionInfo order={order} /> : null}
      <div className="flex flex-wrap items-start gap-2">
        <PayInvoiceButton order={order} />
        <PayBalanceButton order={order} />
        {hasReview ? (
          <button type="button" className={smallButton} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "Hide preview & notes" : "Preview & revision notes"}
            {openNotes ? ` (${openNotes} open)` : ""}
          </button>
        ) : null}
        <Link href={`/bookings/${order.id}`} className={smallButton}>View details</Link>
      </div>
      {active ? <FinalFiles order={order} policy={policy} /> : null}
      {open && hasReview ? (
        <div className="border-t border-white/10 pt-4">
          <Delivery order={order} policy={policy} onChange={onChange} showPay={false} showFinal={false} />
        </div>
      ) : null}
    </article>
  );
}

function PrefsForm({ initial }: { initial: ClientPrefs }) {
  const [prefs, setPrefs] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const set = (patch: Partial<ClientPrefs>) => {
    setPrefs({ ...prefs, ...patch });
    setMsg(null);
  };
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const data = await studioFetch<{ prefs: ClientPrefs }>("/api/studio/prefs", { method: "PUT", body: prefs });
      setPrefs(data.prefs);
      setMsg({ tone: "ok", text: "Preferences saved." });
    } catch (err) {
      setMsg({ tone: "error", text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className={cx(card, "space-y-4")}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Contact name" htmlFor="pref-name">
          <input id="pref-name" className={inputClass} maxLength={120} value={prefs.contactName} onChange={(e) => set({ contactName: e.target.value })} autoComplete="name" />
        </Field>
        <Field label="Phone" htmlFor="pref-phone">
          <input id="pref-phone" type="tel" className={inputClass} maxLength={40} value={prefs.phone} onChange={(e) => set({ phone: e.target.value })} autoComplete="tel" />
        </Field>
        <Field label="Preferred call platform" htmlFor="pref-platform">
          <select id="pref-platform" className={inputClass} value={prefs.preferredPlatform} onChange={(e) => set({ preferredPlatform: e.target.value })}>
            <option value="">No preference</option>
            {MEETING_PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </Field>
      </div>
      <fieldset className="space-y-2 text-sm text-white">
        <legend className="mb-2 text-xs font-semibold tracking-wide text-secondary uppercase">Email preferences</legend>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="h-4 w-4 accent-[#E11D2E]" checked={prefs.emailReminders} onChange={(e) => set({ emailReminders: e.target.checked })} />
          Balance reminders
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="h-4 w-4 accent-[#E11D2E]" checked={prefs.emailRevisionReplies} onChange={(e) => set({ emailRevisionReplies: e.target.checked })} />
          Studio replies to my revision notes
        </label>
        <p className="text-xs text-[#A1A1AA]">Confirmations, receipts, and delivery emails are always sent.</p>
      </fieldset>
      <button type="submit" className={primaryButton} disabled={busy}>{busy ? "Saving…" : "Save preferences"}</button>
      {msg ? <Banner tone={msg.tone}>{msg.text}</Banner> : null}
    </form>
  );
}

const NEWS = { subscribed: "Subscribed", unsubscribed: "Unsubscribed", none: "Not subscribed" };
const PERK = { available: "Free master available", used: "Free master used", none: "No free master claimed" };

export function BookingsHub({ embedded = false }: { embedded?: boolean }) {
  const auth = useAuth();
  const { openAuth } = auth;
  const hydrated = useHydrated();
  const loading = !hydrated || auth.loading;
  const user = hydrated ? auth.user : null;
  const [state, setState] = useState<{ hub: HubData; now: number; userId: string } | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const userId = user?.id ?? "";

  useEffect(() => {
    if (loading || !userId) return;
    let active = true;
    studioFetch<{ hub: HubData }>("/api/studio/orders")
      .then(({ hub }) => {
        if (!active) return;
        setError("");
        setState({ hub, now: Date.now(), userId });
      })
      .catch((err) => active && setError(errorText(err)));
    return () => {
      active = false;
    };
  }, [userId, loading, attempt]);

  const hub = state && state.userId === userId ? state.hub : null;
  const update = (next: OrderView) =>
    setState((s) => (s ? { ...s, hub: { ...s.hub, orders: s.hub.orders.map((o) => (o.id === next.id ? next : o)) } } : s));

  let body: ReactNode;
  if (loading) body = <p className="text-sm text-[#CBD5E1]" role="status">Loading your bookings…</p>;
  else if (!user || (hub && !hub.viewer.signedIn)) {
    body = (
      <div className={cx(card, "space-y-4")}>
        <p className="text-sm leading-6 text-[#CBD5E1]">
          Sign in to see your sessions, previews, and downloads. Booked as a guest? Use the link in your confirmation email, or create a profile with the same email and confirm it to bring those bookings here.
        </p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={primaryButton} onClick={() => openAuth("signin")}>Sign in</button>
          <button type="button" className={ghostButton} onClick={() => openAuth("signup")}>Create a profile</button>
        </div>
      </div>
    );
  } else if (error) {
    body = (
      <div className="space-y-3">
        <Banner tone="error">{error}</Banner>
        <button type="button" className={smallButton} onClick={() => setAttempt((n) => n + 1)}>Try again</button>
      </div>
    );
  } else if (!hub || !state) body = <p className="text-sm text-[#CBD5E1]" role="status">Loading your bookings…</p>;
  else {
    const upcoming = hub.orders
      .filter((o) => isActiveOrder(o) && o.sessionStart && Date.parse(o.sessionEnd ?? o.sessionStart) > state.now)
      .sort((a, b) => Date.parse(a.sessionStart!) - Date.parse(b.sessionStart!));
    const receipts = hub.orders.filter((o) => o.agreement && o.paymentStatus !== "pending");
    body = (
      <div className="space-y-8">
        {!hub.viewer.verified ? (
          <Banner tone="error">Confirm {hub.viewer.email} to bring guest bookings into this profile. Until then, use the link in your confirmation email.</Banner>
        ) : null}

        <Block title="Upcoming sessions">
          {upcoming.length ? (
            upcoming.map((o) => (
              <article key={o.id} className={cx(card, "space-y-3 border-[#E11D2E]/40")}>
                <Link href={`/bookings/${o.id}`} className="block font-semibold break-words text-white hover:underline">
                  {o.projectTitle} <span className="font-normal text-[#CBD5E1]">· {o.packageName}</span>
                </Link>
                <SessionInfo order={o} />
              </article>
            ))
          ) : (
            <p className="text-sm text-[#A1A1AA]">No upcoming sessions.</p>
          )}
        </Block>

        {hub.orders.length === 0 ? (
          <div className={cx(card, "space-y-3")}>
            <p className="text-sm text-[#CBD5E1]">
              You don&apos;t have any studio bookings here yet. Older bookings are in <Link href="/studio?tab=orders" className="underline">order history</Link>.
            </p>
            <Link href="/book" className={primaryButton}>Book a session</Link>
          </div>
        ) : (
          GROUPS.map(([group, label]) => {
            const list = hub.orders.filter((o) => o.group === group);
            if (!list.length) return null;
            return (
              <Block key={group} title={`${label} (${list.length})`}>
                {list.map((o) => <OrderCard key={o.id} order={o} policy={hub.policy} onChange={update} />)}
              </Block>
            );
          })
        )}

        {receipts.length ? (
          <Block title="Signed agreements">
            <ul className={cx(card, "divide-y divide-white/10 py-1 sm:py-1")}>
              {receipts.map((o) => (
                <li key={o.id} className="py-3">
                  <p className="mb-1 text-xs font-semibold tracking-wide text-[#FF8FA3] uppercase">{o.projectTitle}</p>
                  <ReceiptLines receipt={o.agreement!} />
                </li>
              ))}
            </ul>
          </Block>
        ) : null}

        <Block title="Perks">
          {hub.perks ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className={card}>
                <p className="text-xs font-semibold tracking-wide text-[#A1A1AA] uppercase">Newsletter</p>
                <p className="mt-1 font-semibold text-white">{NEWS[hub.perks.newsletter]}</p>
                <Link href="/newsletter" className="mt-2 inline-block text-sm text-[#FF8FA3] underline underline-offset-2">
                  {hub.perks.newsletter === "subscribed" ? "Newsletter page" : "Join the newsletter"}
                </Link>
              </div>
              <div className={card}>
                <p className="text-xs font-semibold tracking-wide text-[#A1A1AA] uppercase">Free AI Master perk</p>
                <p className="mt-1 font-semibold text-white">{PERK[hub.perks.aiMaster]}</p>
                <Link href="/book?tab=ai-master" className="mt-2 inline-block text-sm text-[#FF8FA3] underline underline-offset-2">Open Instant AI Master</Link>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[#A1A1AA]">Confirm your email to see newsletter and AI Master perks.</p>
          )}
        </Block>

        {hub.prefs ? (
          <Block title="Contact & email preferences">
            <PrefsForm initial={hub.prefs} />
          </Block>
        ) : null}
      </div>
    );
  }

  if (embedded) return body;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-[#FF8FA3] uppercase">Client hub</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-white">My bookings</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/book" className={smallButton}>Book a session</Link>
          {user ? <Link href="/account" className={smallButton}>Profile &amp; settings</Link> : null}
        </div>
      </div>
      {body}
    </div>
  );
}
