"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ADMIN_ACCENT, ADMIN_GLASS } from "@/lib/admin-ui";
import {
  ALBUM_EXTRA_TRACK_FEE,
  ALL_BOOK_PACKAGES,
  mixMasterTurnaroundLabel,
  packageDueTodayCents,
  packageTurnaroundLabel,
} from "@/lib/catalog";
import { cx, money } from "@/lib/format";
import { DEFAULT_PODCAST_TIERS, podcastBookingName, podcastTurnaroundLabel, type PublicPodcastCatalog } from "@/lib/podcast";
import { errorText, studioFetch, usd } from "@/lib/studio/client";
import type { CustomInvoiceStatus, CustomInvoiceView } from "@/lib/studio/types";
import type { MixPackage } from "@/lib/types";
import {
  Grid,
  Loading,
  MoneyInput,
  Notice,
  Pill,
  SaveRow,
  Section,
  smallButton,
  TextArea,
  TextInput,
  useAction,
  useResource,
  type StudioTabProps,
} from "@/components/admin/studio/studio-admin-ui";
import { inputClass } from "@/components/ui";

type BookingOption = {
  id: string;
  clientName: string;
  clientEmail: string;
  projectTitle: string;
  packageName: string;
  status: string;
  createdAt: string;
};

type InvoicesPayload = {
  invoices: CustomInvoiceView[];
  bookings: BookingOption[];
};

type PrefillOption = {
  id: string;
  group: string;
  label: string;
  title: string;
  description: string;
  price: number;
  turnaround: string;
};

const INVOICES_URL = "/api/admin/studio/invoices";

const STATUS_LABELS: Record<CustomInvoiceStatus, string> = {
  sent: "Sent",
  deposit_paid: "Deposit Paid",
  paid_in_full: "Paid in Full",
  cancelled: "Cancelled",
};

function statusTone(status: CustomInvoiceStatus): "accent" | "ok" | "warn" | "muted" {
  if (status === "paid_in_full") return "ok";
  if (status === "deposit_paid") return "accent";
  if (status === "sent") return "warn";
  return "muted";
}

function readInitialBookingId() {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("booking") ?? "";
}

function groupLabel(pkg: MixPackage) {
  if (pkg.id.endsWith("-3") || pkg.id.endsWith("-5")) return "Track Packs";
  if (pkg.category === "mix") return "Mixing & Mastering";
  if (pkg.category === "video") return "Video Clips & Editing";
  return "Bundles";
}

export function CustomInvoicesTab({ navigate }: StudioTabProps) {
  const resource = useResource<InvoicesPayload>(INVOICES_URL);
  const [livePackages, setLivePackages] = useState<MixPackage[] | null>(null);
  const [livePodcast, setLivePodcast] = useState<PublicPodcastCatalog | null>(null);

  const [prefillId, setPrefillId] = useState("");
  const [linkedBookingId, setLinkedBookingId] = useState(readInitialBookingId);
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [totalDollars, setTotalDollars] = useState("");
  const [paymentMode, setPaymentMode] = useState<"deposit" | "full">("deposit");
  const [dueDate, setDueDate] = useState("");
  const [turnaroundNote, setTurnaroundNote] = useState("");
  const [notes, setNotes] = useState("");

  const [statusFilter, setStatusFilter] = useState<"all" | CustomInvoiceStatus>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rowMessage, setRowMessage] = useState<{ id: string; tone: "ok" | "error"; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState("");
  const createAction = useAction();

  const linkedBooking = useMemo(
    () => (linkedBookingId ? resource.data?.bookings.find((b) => b.id === linkedBookingId) ?? null : null),
    [linkedBookingId, resource.data],
  );
  const effectiveClientName = clientName || linkedBooking?.clientName || "";
  const effectiveClientEmail = clientEmail || linkedBooking?.clientEmail || "";

  useEffect(() => {
    let active = true;
    fetch("/api/site/content", { cache: "no-store" })
      .then((res) => res.json() as Promise<{ ok?: boolean; packages?: MixPackage[] }>)
      .then((data) => {
        if (active && data.ok && Array.isArray(data.packages) && data.packages.length) {
          setLivePackages(data.packages);
        }
      })
      .catch(() => undefined);
    fetch("/api/podcast", { cache: "no-store" })
      .then((res) => res.json() as Promise<{ ok?: boolean; podcast?: PublicPodcastCatalog }>)
      .then((data) => {
        if (active && data.ok && data.podcast) setLivePodcast(data.podcast);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const prefillOptions = useMemo<PrefillOption[]>(() => {
    const pkgs = livePackages ?? ALL_BOOK_PACKAGES;
    const items: PrefillOption[] = pkgs.map((pkg) => ({
      id: pkg.id,
      group: groupLabel(pkg),
      label: `${pkg.name} — ${money(pkg.price)}`,
      title: pkg.name,
      description: pkg.summary,
      price: pkg.price,
      turnaround: pkg.category === "mix" ? mixMasterTurnaroundLabel(pkg) : packageTurnaroundLabel(pkg),
    }));
    items.push({
      id: "album-extra-track",
      group: "Mixing & Mastering",
      label: `Additional Album Track — ${money(ALBUM_EXTRA_TRACK_FEE)}`,
      title: "Additional Album Track (Mix & Master)",
      description: "Additional track beyond the 10-track album package.",
      price: ALBUM_EXTRA_TRACK_FEE,
      turnaround: "3–4 weeks",
    });
    const tiers = livePodcast?.tiers ?? DEFAULT_PODCAST_TIERS;
    for (const tier of tiers) {
      const name = podcastBookingName(tier);
      items.push({
        id: tier.id,
        group: "Podcast Editing",
        label: `${name} — ${money(tier.price)}`,
        title: name,
        description: tier.description.replace(/\n+/g, " · "),
        price: tier.price,
        turnaround: podcastTurnaroundLabel(tier),
      });
    }
    return items;
  }, [livePackages, livePodcast]);

  const groupedPrefills = useMemo(() => {
    const map = new Map<string, PrefillOption[]>();
    for (const opt of prefillOptions) {
      map.set(opt.group, [...(map.get(opt.group) ?? []), opt]);
    }
    return Array.from(map.entries());
  }, [prefillOptions]);

  function onSelectPrefill(id: string) {
    setPrefillId(id);
    const chosen = prefillOptions.find((o) => o.id === id);
    if (!chosen) return;
    setTitle(chosen.title);
    setDescription(chosen.description);
    setTotalDollars(chosen.price.toFixed(2));
    setTurnaroundNote(chosen.turnaround);
  }

  function onSelectBooking(id: string) {
    setLinkedBookingId(id);
    if (!id) return;
    const match = resource.data?.bookings.find((b) => b.id === id);
    if (!match) return;
    if (!clientName.trim()) setClientName(match.clientName);
    if (!clientEmail.trim()) setClientEmail(match.clientEmail);
  }

  const parsedTotalCents = useMemo(() => {
    const n = Number(totalDollars);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.round(n * 100);
  }, [totalDollars]);

  const dueTodayCents = parsedTotalCents > 0 ? packageDueTodayCents(parsedTotalCents, paymentMode) : 0;
  const remainingBalanceCents = Math.max(0, parsedTotalCents - dueTodayCents);

  function handleCreate(e: FormEvent) {
    e.preventDefault();
    void createAction.run(async () => {
      if (!effectiveClientName.trim()) throw new Error("Enter the client's name.");
      if (!effectiveClientEmail.trim()) throw new Error("Enter the client's email.");
      if (!title.trim()) throw new Error("Enter a line item title.");
      if (parsedTotalCents < (paymentMode === "deposit" ? 100 : 50)) {
        throw new Error(
          paymentMode === "deposit"
            ? "Total amount must be at least $1.00 when using a 50% deposit."
            : "Total amount must be at least $0.50.",
        );
      }
      const res = await studioFetch<{ invoice: CustomInvoiceView; emailSent: boolean; emailStubbed: boolean }>(INVOICES_URL, {
        method: "POST",
        body: {
          clientName: effectiveClientName.trim(),
          clientEmail: effectiveClientEmail.trim().toLowerCase(),
          title: title.trim(),
          description: description.trim(),
          totalCents: parsedTotalCents,
          paymentMode,
          notes: notes.trim(),
          dueDate: dueDate.trim() || null,
          turnaroundNote: turnaroundNote.trim(),
          serviceId: prefillId || null,
          linkedBookingId: linkedBookingId || null,
        },
      });
      resource.setData((prev) => ({
        ...prev,
        invoices: [res.invoice, ...prev.invoices.filter((i) => i.id !== res.invoice.id)],
      }));
      setPrefillId("");
      setLinkedBookingId("");
      setClientName("");
      setClientEmail("");
      setTitle("");
      setDescription("");
      setTotalDollars("");
      setDueDate("");
      setTurnaroundNote("");
      setNotes("");
      if (!res.emailSent) {
        return `Invoice ${res.invoice.invoiceNumber} created with Stripe Checkout link, but Resend email did not deliver. Copy the link below or click Resend.`;
      }
      return res.emailStubbed
        ? `Invoice ${res.invoice.invoiceNumber} created (Resend stubbed in local mode).`
        : `Invoice ${res.invoice.invoiceNumber} created and emailed to ${res.invoice.clientEmail}.`;
    });
  }

  async function handleResend(inv: CustomInvoiceView) {
    setBusyId(inv.id);
    setRowMessage(null);
    try {
      const res = await studioFetch<{ invoice: CustomInvoiceView; emailSent: boolean; emailStubbed: boolean }>(
        `${INVOICES_URL}/${inv.id}`,
        { method: "POST", body: { action: "resend" } },
      );
      resource.setData((prev) => ({
        ...prev,
        invoices: prev.invoices.map((item) => (item.id === inv.id ? res.invoice : item)),
      }));
      const kind = inv.status === "deposit_paid" ? "Remaining 50% balance link" : "Fresh Stripe Checkout link";
      setRowMessage({
        id: inv.id,
        tone: res.emailSent ? "ok" : "error",
        text: res.emailSent
          ? `${kind} generated and emailed to ${inv.clientEmail}.`
          : `${kind} generated, but email delivery failed. Copy the link manually.`,
      });
    } catch (err) {
      setRowMessage({ id: inv.id, tone: "error", text: errorText(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(inv: CustomInvoiceView) {
    const reason = window.prompt(
      `Cancel invoice ${inv.invoiceNumber} (${inv.title})? Optional cancellation note for the client:`,
      "",
    );
    if (reason === null) return;
    setBusyId(inv.id);
    setRowMessage(null);
    try {
      const res = await studioFetch<{ invoice: CustomInvoiceView }>(`${INVOICES_URL}/${inv.id}`, {
        method: "POST",
        body: { action: "cancel", reason },
      });
      resource.setData((prev) => ({
        ...prev,
        invoices: prev.invoices.map((item) => (item.id === inv.id ? res.invoice : item)),
      }));
      setRowMessage({ id: inv.id, tone: "ok", text: `Invoice ${inv.invoiceNumber} cancelled.` });
    } catch (err) {
      setRowMessage({ id: inv.id, tone: "error", text: errorText(err) });
    } finally {
      setBusyId(null);
    }
  }

  function copyLink(key: string, url: string) {
    navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? "" : prev)), 2500);
  }

  if (!resource.data) {
    return <Loading error={resource.error} label="Custom Invoices" onRetry={() => void resource.reload()} />;
  }

  const invoices = resource.data.invoices;
  const visibleInvoices =
    statusFilter === "all" ? invoices : invoices.filter((inv) => inv.status === statusFilter);

  const counts = {
    all: invoices.length,
    sent: invoices.filter((i) => i.status === "sent").length,
    deposit_paid: invoices.filter((i) => i.status === "deposit_paid").length,
    paid_in_full: invoices.filter((i) => i.status === "paid_in_full").length,
    cancelled: invoices.filter((i) => i.status === "cancelled").length,
  };

  return (
    <div className="space-y-6">
      <Section
        title="Send Custom Invoice"
        description="Create a one-off Stripe Checkout invoice (50% non-refundable deposit or pay in full), email a branded Resend invoice from 10kundergroundmix.com, and sync automatically to the client's profile."
      >
        <form onSubmit={handleCreate} noValidate className="space-y-4">
          <Grid>
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium text-white">Prefill from service catalog (optional)</span>
              <select
                className={inputClass}
                value={prefillId}
                onChange={(e) => onSelectPrefill(e.target.value)}
              >
                <option value="">Custom line item…</option>
                {groupedPrefills.map(([group, opts]) => (
                  <optgroup key={group} label={group}>
                    {opts.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium text-white">Link to existing booking (optional)</span>
              <select
                className={inputClass}
                value={linkedBookingId}
                onChange={(e) => onSelectBooking(e.target.value)}
              >
                <option value="">Create standalone studio order</option>
                {resource.data.bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.projectTitle || b.packageName} — {b.clientName || b.clientEmail} ({b.createdAt.slice(0, 10)})
                  </option>
                ))}
              </select>
            </label>
          </Grid>

          <Grid>
            <TextInput
              label="Client name"
              required
              maxLength={120}
              placeholder="Artist / client full name"
              value={effectiveClientName}
              onChange={setClientName}
            />
            <TextInput
              label="Client email"
              required
              maxLength={200}
              placeholder="client@example.com"
              value={effectiveClientEmail}
              onChange={setClientEmail}
            />
          </Grid>

          <Grid>
            <TextInput
              label="Line item title"
              required
              maxLength={160}
              placeholder="e.g. Full Mix + Master or Custom 12-Track Album"
              value={title}
              onChange={setTitle}
            />
            <MoneyInput
              label="Total amount (USD)"
              required
              placeholder="275.00"
              value={totalDollars}
              onChange={setTotalDollars}
              hint={
                parsedTotalCents > 0
                  ? paymentMode === "deposit"
                    ? `Due now (50% deposit): ${usd(dueTodayCents)} · Remaining 50% balance: ${usd(remainingBalanceCents)}`
                    : `Due now (100% Pay in Full): ${usd(dueTodayCents)}`
                  : "Enter the full invoice total before splitting deposit."
              }
            />
          </Grid>

          <TextArea
            label="Line item description (optional)"
            maxLength={1000}
            rows={2}
            placeholder="Deliverables, track count, footage specs, etc."
            value={description}
            onChange={setDescription}
          />

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-white">Payment mode</legend>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {[
                {
                  id: "deposit" as const,
                  title: "50% Non-Refundable Deposit",
                  copy: "Client pays 50% now; remaining 50% balance due before final R2 release.",
                },
                {
                  id: "full" as const,
                  title: "Pay in Full (100%)",
                  copy: "Client pays the complete invoice total up front.",
                },
              ].map((opt) => {
                const selected = paymentMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPaymentMode(opt.id)}
                    className={cx(
                      "rounded-xl border p-3.5 text-left transition",
                      selected
                        ? "border-[#E11D2E] bg-[#E11D2E]/12 text-white"
                        : "border-white/12 bg-black/30 text-[#CBD5E1] hover:border-white/25",
                    )}
                  >
                    <span className="block text-sm font-semibold text-white">{opt.title}</span>
                    <span className="mt-1 block text-xs text-[#A1A1AA]">{opt.copy}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <Grid>
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium text-white">Due date (optional)</span>
              <input
                type="date"
                className={inputClass}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </label>
            <TextInput
              label="Turnaround note (optional)"
              maxLength={160}
              placeholder="e.g. Up to 5–10 business days"
              value={turnaroundNote}
              onChange={setTurnaroundNote}
            />
          </Grid>

          <TextArea
            label="Notes for client (optional)"
            maxLength={1500}
            rows={3}
            placeholder="Special instructions, revision expectations, or file upload notes…"
            value={notes}
            onChange={setNotes}
          />

          <Notice>
            Stripe Checkout links expire after 24 hours. Clients also receive a signed order link so they can always
            generate a fresh Checkout session or pay the remaining 50% balance from their profile.
          </Notice>

          <SaveRow
            action={createAction}
            label={
              parsedTotalCents > 0
                ? `Create & Email Invoice (${usd(dueTodayCents)} due)`
                : "Create & Email Invoice"
            }
          />
        </form>
      </Section>

      <Section
        title={`Sent Custom Invoices (${invoices.length})`}
        description="Track invoice status, refresh expired 24-hour Stripe Checkout links, request remaining 50% balances, or cancel unpaid invoices."
        actions={
          <button type="button" className={smallButton} onClick={() => void resource.reload()}>
            Refresh
          </button>
        }
      >
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter invoices by status">
          {(
            [
              ["all", `All (${counts.all})`],
              ["sent", `Sent (${counts.sent})`],
              ["deposit_paid", `Deposit Paid (${counts.deposit_paid})`],
              ["paid_in_full", `Paid in Full (${counts.paid_in_full})`],
              ["cancelled", `Cancelled (${counts.cancelled})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={statusFilter === key}
              onClick={() => setStatusFilter(key)}
              className={cx(
                "min-h-9 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                statusFilter === key
                  ? "border-[#E11D2E]/60 bg-[#E11D2E]/15 text-white"
                  : "border-white/[0.12] text-[#A1A1AA] hover:text-white",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {visibleInvoices.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-[#A1A1AA]">
            No custom invoices in this view yet.
          </p>
        ) : (
          <ul className="space-y-3">
            {visibleInvoices.map((inv) => {
              const activePayUrl = inv.status === "deposit_paid" ? inv.balanceCheckoutUrl : inv.checkoutUrl;
              const activeExpiry = inv.status === "deposit_paid" ? inv.balanceExpiresAt : inv.checkoutExpiresAt;
              const isExpired =
                Boolean(activeExpiry) &&
                (inv.status === "sent" || inv.status === "deposit_paid") &&
                Date.parse(activeExpiry!) < resource.now;
              const isBusy = busyId === inv.id;

              return (
                <li key={inv.id} className={cx(ADMIN_GLASS, "space-y-3 p-4")}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold" style={{ color: ADMIN_ACCENT }}>
                          {inv.invoiceNumber}
                        </span>
                        <Pill tone={statusTone(inv.status)}>{STATUS_LABELS[inv.status]}</Pill>
                        <Pill>{inv.paymentMode === "deposit" ? "50% Deposit" : "Pay in Full"}</Pill>
                        {isExpired ? <Pill tone="warn">24h Link Expired</Pill> : null}
                      </div>
                      <h4 className="mt-1.5 font-display text-lg font-semibold text-white">{inv.title}</h4>
                      <p className="text-sm text-[#CBD5E1]">
                        {inv.clientName} ·{" "}
                        <a href={`mailto:${inv.clientEmail}`} className="underline underline-offset-2 hover:text-white">
                          {inv.clientEmail}
                        </a>
                      </p>
                    </div>
                    <div className="text-right text-sm tabular-nums">
                      <p className="font-semibold text-white">Total {usd(inv.totalCents)}</p>
                      <p className="text-xs text-[#A1A1AA]">
                        Paid {usd(inv.amountPaidCents)}
                        {inv.balanceCents > 0 ? ` · Balance ${usd(inv.balanceCents)}` : ""}
                      </p>
                    </div>
                  </div>

                  {inv.description ? <p className="text-sm text-[#D4D4D8]">{inv.description}</p> : null}
                  {inv.notes ? <p className="whitespace-pre-wrap text-xs text-[#A1A1AA]">Note: {inv.notes}</p> : null}

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#A1A1AA]">
                    <span>Sent {inv.sentAt.slice(0, 10)}</span>
                    {inv.resendCount > 0 ? <span>Resent ×{inv.resendCount}</span> : null}
                    {inv.dueDate ? <span>Due {inv.dueDate}</span> : null}
                    {inv.turnaroundNote ? <span>Turnaround: {inv.turnaroundNote}</span> : null}
                    {inv.linkedBookingId ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/admin?tab=orders&booking=${inv.linkedBookingId}`)}
                        className="font-semibold text-[#FF8FA3] underline underline-offset-2"
                      >
                        Linked booking
                      </button>
                    ) : null}
                    {inv.cancelReason ? <span>Cancelled: {inv.cancelReason}</span> : null}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {inv.status === "sent" ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        className={smallButton}
                        onClick={() => void handleResend(inv)}
                      >
                        {isBusy ? "Working…" : isExpired ? "New Checkout Link & Resend" : "Resend / New Link"}
                      </button>
                    ) : null}

                    {inv.status === "deposit_paid" ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        className={smallButton}
                        onClick={() => void handleResend(inv)}
                      >
                        {isBusy ? "Working…" : `Email Remaining 50% Link (${usd(inv.balanceCents)})`}
                      </button>
                    ) : null}

                    {activePayUrl && (inv.status === "sent" || inv.status === "deposit_paid") ? (
                      <button
                        type="button"
                        className={smallButton}
                        onClick={() => copyLink(`pay-${inv.id}`, activePayUrl)}
                      >
                        {copiedKey === `pay-${inv.id}` ? "Copied Checkout URL" : "Copy Checkout Link"}
                      </button>
                    ) : null}

                    <button
                      type="button"
                      className={smallButton}
                      onClick={() => copyLink(`client-${inv.id}`, inv.clientUrl)}
                    >
                      {copiedKey === `client-${inv.id}` ? "Copied Client Link" : "Copy Client Link"}
                    </button>

                    <button
                      type="button"
                      className={smallButton}
                      onClick={() => navigate(`/admin?tab=orders&booking=${inv.orderId}`)}
                    >
                      Manage Order &amp; Files
                    </button>

                    {inv.status === "sent" || inv.status === "deposit_paid" ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        className="min-h-9 rounded-full border border-[#E11D2E]/45 px-3.5 py-1.5 text-xs font-semibold text-[#FCA5A5] hover:bg-[#E11D2E]/15 disabled:opacity-50"
                        onClick={() => void handleCancel(inv)}
                      >
                        Cancel Invoice
                      </button>
                    ) : null}
                  </div>

                  {rowMessage?.id === inv.id ? (
                    <p
                      role="status"
                      className={cx("text-xs font-semibold", rowMessage.tone === "ok" ? "text-emerald-300" : "text-[#FF8FA3]")}
                    >
                      {rowMessage.text}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}
