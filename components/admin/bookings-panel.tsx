"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ADMIN_ACCENT, ADMIN_GLASS } from "@/lib/admin-ui";
import { cx } from "@/lib/format";
import { Banner, primaryButton } from "@/components/ui";
import { PodcastBookingDetails, PodcastBookingTag } from "@/components/admin/podcast-booking-details";
import type { PodcastBookingSummary } from "@/lib/podcast";
import type { AdminOrderView } from "@/lib/studio/types";
import { StudioOrderAdmin } from "@/components/admin/studio/studio-order-admin";

type AdminBooking = {
  id: string;
  clientName: string | null;
  clientEmail: string | null;
  projectTitle: string | null;
  packageId: string | null;
  packageName: string | null;
  rush: boolean;
  status: string | null;
  createdAt: string | null;
  referenceUrl: string | null;
  stemsUrl: string | null;
  mixNotes: string | null;
  editingNotes: string | null;
  payment: string | null;
  quotedPrice: string | null;
  dueToday: string | null;
  podcast?: PodcastBookingSummary | null;
};

const STATUSES = ["Pending", "Awaiting Stems", "In Progress", "Revision", "Delivered", "Completed", "Cancelled"] as const;

/** "Cancelled" is display-only: cancelling goes through the studio booking tools so the slot is freed. */
function statusesFor(status: string | null) {
  return STATUSES.filter((item) => item !== "Cancelled" || status === "Cancelled");
}

const DESKTOP_QUERY = "(min-width: 64rem)";

function subscribeDesktop(onChange: () => void) {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function statusTone(status: string | null) {
  const value = (status ?? "").toLowerCase();
  if (value.includes("deliver") || value.includes("complete")) return "border-emerald-500/40 text-emerald-300";
  if (value.includes("progress") || value.includes("revision")) return "border-[#E11D2E]/45 text-[#FCA5A5]";
  if (value.includes("pending") || value.includes("await")) return "border-amber-500/40 text-amber-200";
  return "border-white/20 text-[#A1A1AA]";
}

export function BookingsPanel({
  linkedId = null,
  onNavigate,
}: {
  linkedId?: string | null;
  onNavigate?: (href: string) => void;
}) {
  const goToInvoice = (bookingId?: string) => {
    const href = bookingId
      ? `/admin?tab=studio&sub=invoices&booking=${encodeURIComponent(bookingId)}`
      : "/admin?tab=studio&sub=invoices";
    if (onNavigate) onNavigate(href);
    else window.location.assign(href);
  };
  const [rows, setRows] = useState<AdminBooking[]>([]);
  const [activeId, setActiveId] = useState<string | null>(linkedId);
  const [expandedId, setExpandedId] = useState<string | null>(linkedId);
  const [loaded, setLoaded] = useState(false);
  const scrolled = useRef(false);
  // Mount the studio tools in one layout only, so each booking loads once.
  const desktop = useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false,
  );
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [podcastOnly, setPodcastOnly] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/admin/bookings");
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        bookings?: AdminBooking[];
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not load bookings.");
        return;
      }
      setLoaded(true);
      setRows(data.bookings ?? []);
      setActiveId((current) => {
        if (current && (current === linkedId || data.bookings?.some((row) => row.id === current))) return current;
        return data.bookings?.[0]?.id ?? null;
      });
    } catch {
      setError("Bookings request failed.");
    }
  }, [linkedId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!linkedId || !loaded || scrolled.current) return;
    scrolled.current = true;
    const target = document.getElementById(`booking-${desktop ? "row" : "card"}-${linkedId}`);
    target?.scrollIntoView({ block: desktop ? "nearest" : "start" });
  }, [linkedId, loaded, desktop]);

  const onStudioChanged = useCallback((order: AdminOrderView) => {
    if (!order.status) return;
    setRows((list) => list.map((row) => (row.id === order.id && row.status !== order.status ? { ...row, status: order.status } : row)));
  }, []);

  const missingLinked = Boolean(linkedId && loaded && activeId === linkedId && !rows.some((row) => row.id === linkedId));

  const podcastCount = rows.filter((row) => row.podcast).length;
  const visible = podcastOnly ? rows.filter((row) => row.podcast) : rows;
  const active = visible.find((row) => row.id === activeId) ?? (podcastOnly ? (visible[0] ?? null) : null);
  const notesLabel = active?.podcast
    ? "Podcast Notes"
    : active?.editingNotes
      ? "Editing Notes"
      : "Mixing Notes";
  const notesBody = active?.editingNotes || active?.mixNotes || "";

  async function setStatus(status: string, id = active?.id) {
    if (!id) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not update status.");
        return;
      }
      await load();
    } catch {
      setError("Status update failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-white">Studio bookings</h2>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Status pills for Pending → Completed. Jump to customer email in one tap.
          </p>
        </div>
        <button
          type="button"
          onClick={() => goToInvoice()}
          className="min-h-10 rounded-full px-4 py-2 text-xs font-semibold text-white transition hover:brightness-110"
          style={{ backgroundImage: `linear-gradient(135deg, #9E1032, ${ADMIN_ACCENT})` }}
        >
          Send Custom Invoice
        </button>
      </div>

      {error ? <Banner tone="error">{error}</Banner> : null}

      {missingLinked && linkedId ? (
        <div className={`${ADMIN_GLASS} space-y-3 p-3 sm:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-[#A1A1AA]">The linked booking is outside the latest 100 bookings.</p>
            <button
              type="button"
              className="min-h-9 rounded-full border border-white/[0.12] px-3 py-1.5 text-xs font-semibold text-white"
              onClick={() => setActiveId(rows[0]?.id ?? null)}
            >
              Close
            </button>
          </div>
          <StudioOrderAdmin key={linkedId} orderId={linkedId} />
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter bookings">
        {[
          { only: false, label: `All bookings (${rows.length})` },
          { only: true, label: `Podcast Editing (${podcastCount})` },
        ].map((filter) => (
          <button
            key={filter.label}
            type="button"
            aria-pressed={podcastOnly === filter.only}
            onClick={() => setPodcastOnly(filter.only)}
            className={cx(
              "min-h-9 rounded-full border px-3 py-1.5 text-xs font-semibold",
              podcastOnly === filter.only
                ? "border-[#E11D2E]/60 bg-[#E11D2E]/15 text-white"
                : "border-white/[0.12] text-[#A1A1AA] hover:text-white",
            )}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {/* Mobile card queue */}
      <ul className="space-y-3 lg:hidden">
        {visible.length === 0 ? (
          <li className={`${ADMIN_GLASS} px-4 py-8 text-center text-sm text-[#A1A1AA]`}>{podcastOnly ? "No podcast bookings yet." : "No bookings yet."}</li>
        ) : (
          visible.map((row) => (
            <li key={row.id} id={`booking-card-${row.id}`} className={`${ADMIN_GLASS} min-w-0 scroll-mt-24 p-4`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  {row.podcast ? <PodcastBookingTag /> : null}
                  <p className="truncate font-semibold text-white">{row.projectTitle || "Untitled"}</p>
                  <p className="mt-1 text-xs text-[#A1A1AA]">
                    {row.packageName || "Package"} · {(row.createdAt ?? "").slice(0, 10)}
                  </p>
                </div>
                <span
                  className={cx(
                    "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                    statusTone(row.status),
                  )}
                >
                  {row.status || "Pending"}
                </span>
              </div>
              {row.clientEmail ? (
                <a
                  href={`mailto:${row.clientEmail}`}
                  className="mt-2 inline-flex text-sm font-semibold hover:underline"
                  style={{ color: ADMIN_ACCENT }}
                >
                  {row.clientName || row.clientEmail}
                </a>
              ) : (
                <p className="mt-2 text-xs text-[#71717A]">{row.clientName || "No email"}</p>
              )}
              {row.podcast ? (
                <>
                  <PodcastBookingDetails summary={row.podcast} clientName={row.clientName} clientEmail={row.clientEmail} />
                  {row.editingNotes || row.mixNotes ? (
                    <p className="mt-2 text-sm whitespace-pre-wrap text-[#D4D4D8]">{row.editingNotes || row.mixNotes}</p>
                  ) : null}
                </>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                {statusesFor(row.status).map((status) => (
                  <button
                    key={status}
                    type="button"
                    disabled={pending || row.status === status}
                    onClick={() => void setStatus(status, row.id)}
                    className={cx(
                      "min-h-9 rounded-full border px-3 py-1.5 text-xs font-semibold",
                      row.status === status
                        ? "border-transparent text-white"
                        : "border-white/[0.12] text-[#A1A1AA]",
                    )}
                    style={
                      row.status === status
                        ? { backgroundImage: `linear-gradient(135deg, #9E1032, ${ADMIN_ACCENT})` }
                        : undefined
                    }
                  >
                    {status}
                  </button>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-expanded={expandedId === row.id}
                  onClick={() => setExpandedId(expandedId === row.id ? null : row.id)}
                  className="min-h-10 flex-1 rounded-xl border border-[#E11D2E]/40 bg-[#E11D2E]/10 px-3 py-2 text-sm font-semibold text-white"
                >
                  {expandedId === row.id ? "Hide booking details" : "Payment, delivery & schedule"}
                </button>
                <button
                  type="button"
                  onClick={() => goToInvoice(row.id)}
                  className="min-h-10 rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-white hover:bg-white/[0.06]"
                >
                  Custom Invoice
                </button>
              </div>
              {expandedId === row.id && !desktop ? (
                <div className="mt-3">
                  <StudioOrderAdmin key={row.id} orderId={row.id} onChanged={onStudioChanged} />
                </div>
              ) : null}
            </li>
          ))
        )}
      </ul>

      {/* Desktop split view */}
      <div className="hidden gap-4 lg:grid lg:grid-cols-[320px_minmax(0,1fr)]">
        <ul className={`${ADMIN_GLASS} max-h-[70dvh] space-y-2 self-start overflow-y-auto p-2`}>
          {visible.length === 0 ? (
            <li className="px-3 py-8 text-center text-sm text-[#A1A1AA]">{podcastOnly ? "No podcast bookings yet." : "No bookings yet."}</li>
          ) : (
            visible.map((row) => (
              <li key={row.id} id={`booking-row-${row.id}`}>
                <button
                  type="button"
                  onClick={() => setActiveId(row.id)}
                  className={cx(
                    "w-full rounded-xl border px-3 py-3 text-left transition",
                    active?.id === row.id
                      ? "border-[#E11D2E]/50 bg-white/[0.05]"
                      : "border-transparent hover:border-white/[0.08] hover:bg-white/[0.03]",
                  )}
                >
                  {row.podcast ? <PodcastBookingTag /> : null}
                  <p className="truncate text-sm font-semibold text-white">{row.projectTitle || "Untitled"}</p>
                  <p className="truncate text-xs text-[#A1A1AA]">
                    {row.packageName || "Package"} · {row.status || "—"}
                  </p>
                </button>
              </li>
            ))
          )}
        </ul>

        {active ? (
          <div className={`${ADMIN_GLASS} min-w-0 p-5`}>
            <p className="text-xs font-semibold tracking-wide uppercase" style={{ color: ADMIN_ACCENT }}>
              Booking detail
            </p>
            <h3 className="mt-2 font-display text-2xl font-semibold text-white">
              {active.projectTitle || "Untitled project"}
            </h3>
            <p className="mt-1 text-sm text-[#A1A1AA]">
              {active.clientName || "Client"}
              {active.clientEmail ? (
                <>
                  {" · "}
                  <a href={`mailto:${active.clientEmail}`} className="font-semibold hover:underline" style={{ color: ADMIN_ACCENT }}>
                    {active.clientEmail}
                  </a>
                </>
              ) : null}
            </p>
            <p className="mt-2 text-sm text-[#71717A]">
              {active.packageName || "Package"}
              {active.rush ? " · Rush" : ""}
              {active.payment ? ` · ${active.payment}` : ""}
              {active.quotedPrice ? ` · ${active.quotedPrice}` : ""}
              {active.dueToday ? ` (due ${active.dueToday})` : ""}
            </p>
            <p className="mt-1 text-xs text-[#71717A]">{active.createdAt?.slice(0, 16) || ""}</p>
            {active.podcast ? (
              <PodcastBookingDetails
                summary={active.podcast}
                clientName={active.clientName}
                clientEmail={active.clientEmail}
              />
            ) : null}

            <div className="mt-5 space-y-4">
              <div>
                <p className="text-xs font-semibold tracking-wide text-[#A1A1AA] uppercase">{notesLabel}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#D4D4D8]">
                  {notesBody || "No notes provided."}
                </p>
              </div>

              {active.mixNotes && active.editingNotes ? (
                <div>
                  <p className="text-xs font-semibold tracking-wide text-[#A1A1AA] uppercase">Mixing Notes</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#D4D4D8]">{active.mixNotes}</p>
                </div>
              ) : null}

              <div>
                <p className="text-xs font-semibold tracking-wide text-[#A1A1AA] uppercase">Reference</p>
                {active.referenceUrl ? (
                  <a
                    href={active.referenceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex break-all text-sm font-semibold hover:underline"
                    style={{ color: ADMIN_ACCENT }}
                  >
                    {active.referenceUrl}
                  </a>
                ) : (
                  <p className="mt-2 text-sm text-[#71717A]">No reference link.</p>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              {statusesFor(active.status).map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={pending || active.status === status}
                  onClick={() => void setStatus(status)}
                  className={cx(
                    "min-h-9 rounded-full border px-3 py-1.5 text-xs font-semibold",
                    active.status === status
                      ? "border-transparent text-white"
                      : "border-white/[0.12] text-[#A1A1AA] hover:border-[#E11D2E]/40 hover:text-white",
                  )}
                  style={
                    active.status === status
                      ? { backgroundImage: `linear-gradient(135deg, #9E1032, ${ADMIN_ACCENT})` }
                      : undefined
                  }
                >
                  {status}
                </button>
              ))}
              <button
                type="button"
                className="min-h-9 rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/[0.06]"
                onClick={() => goToInvoice(active.id)}
              >
                Send Custom Invoice
              </button>
              <button
                type="button"
                className={cx(primaryButton, "ml-auto border-0")}
                style={{ backgroundImage: `linear-gradient(135deg, #9E1032, ${ADMIN_ACCENT})` }}
                disabled={pending}
                onClick={() => void load()}
              >
                Refresh
              </button>
            </div>

            {desktop ? (
              <div className="mt-6 border-t border-white/10 pt-6">
                <StudioOrderAdmin key={active.id} orderId={active.id} onChanged={onStudioChanged} />
              </div>
            ) : null}
          </div>
        ) : (
          <div className={`${ADMIN_GLASS} grid min-h-[40dvh] place-items-center border-dashed text-sm text-[#A1A1AA]`}>
            Select a booking to review notes and references.
          </div>
        )}
      </div>
    </div>
  );
}
