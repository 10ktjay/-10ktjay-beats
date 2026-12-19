"use client";

import { useCallback, useEffect, useState } from "react";
import { cx } from "@/lib/format";
import { Banner, primaryButton } from "@/components/ui";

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
};

const STATUSES = ["Awaiting Stems", "In Progress", "Revision", "Delivered"] as const;

export function BookingsPanel() {
  const [rows, setRows] = useState<AdminBooking[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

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
      setRows(data.bookings ?? []);
      setActiveId((current) => {
        if (current && data.bookings?.some((row) => row.id === current)) return current;
        return data.bookings?.[0]?.id ?? null;
      });
    } catch {
      setError("Bookings request failed.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const active = rows.find((row) => row.id === activeId) ?? null;
  const notesLabel = active?.editingNotes ? "Editing Notes" : "Mixing Notes";
  const notesBody = active?.editingNotes || active?.mixNotes || "";

  async function setStatus(status: string) {
    if (!active) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: active.id, status }),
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
      <div>
        <h2 className="font-display text-xl font-semibold text-foreground">Bookings</h2>
        <p className="mt-1 text-sm text-muted">Review mixing notes, editing notes, and reference links before starting.</p>
      </div>

      {error ? <Banner tone="error">{error}</Banner> : null}

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <ul className="max-h-[70dvh] space-y-2 overflow-y-auto rounded-2xl border border-line bg-panel p-2">
          {rows.length === 0 ? (
            <li className="px-3 py-8 text-center text-sm text-muted">No bookings yet.</li>
          ) : (
            rows.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => setActiveId(row.id)}
                  className={cx(
                    "w-full rounded-xl border px-3 py-3 text-left transition",
                    activeId === row.id
                      ? "border-gold bg-canvas"
                      : "border-transparent hover:border-line hover:bg-canvas",
                  )}
                >
                  <p className="truncate text-sm font-semibold text-foreground">{row.projectTitle || "Untitled"}</p>
                  <p className="truncate text-xs text-muted">
                    {row.packageName || "Package"} · {row.status || "—"}
                  </p>
                </button>
              </li>
            ))
          )}
        </ul>

        {active ? (
          <div className="rounded-2xl border border-line bg-panel p-5">
            <p className="text-xs font-semibold tracking-wide text-gold uppercase">Booking detail</p>
            <h3 className="mt-2 font-display text-2xl font-semibold text-foreground">
              {active.projectTitle || "Untitled project"}
            </h3>
            <p className="mt-1 text-sm text-secondary">
              {active.clientName || "Client"}
              {active.clientEmail ? ` · ${active.clientEmail}` : ""}
            </p>
            <p className="mt-2 text-sm text-muted">
              {active.packageName || "Package"}
              {active.rush ? " · Rush" : ""}
              {active.payment ? ` · ${active.payment}` : ""}
              {active.quotedPrice ? ` · ${active.quotedPrice}` : ""}
              {active.dueToday ? ` (due ${active.dueToday})` : ""}
            </p>
            <p className="mt-1 text-xs text-muted">{active.createdAt?.slice(0, 16) || ""}</p>

            <div className="mt-5 space-y-4">
              <div>
                <p className="text-xs font-semibold tracking-wide text-secondary uppercase">{notesLabel}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-secondary">
                  {notesBody || "No notes provided."}
                </p>
              </div>

              {active.mixNotes && active.editingNotes ? (
                <div>
                  <p className="text-xs font-semibold tracking-wide text-secondary uppercase">Mixing Notes</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-secondary">{active.mixNotes}</p>
                </div>
              ) : null}

              <div>
                <p className="text-xs font-semibold tracking-wide text-secondary uppercase">Reference</p>
                {active.referenceUrl ? (
                  <a
                    href={active.referenceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex break-all text-sm font-semibold text-gold hover:underline"
                  >
                    {active.referenceUrl}
                  </a>
                ) : (
                  <p className="mt-2 text-sm text-muted">No reference link.</p>
                )}
              </div>

              {active.stemsUrl ? (
                <div>
                  <p className="text-xs font-semibold tracking-wide text-secondary uppercase">Stems / Footage</p>
                  {active.stemsUrl.startsWith("http") ? (
                    <a
                      href={active.stemsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex break-all text-sm font-semibold text-gold hover:underline"
                    >
                      {active.stemsUrl}
                    </a>
                  ) : (
                    <p className="mt-2 break-all text-sm text-secondary">{active.stemsUrl}</p>
                  )}
                </div>
              ) : null}
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              {STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={pending || active.status === status}
                  onClick={() => void setStatus(status)}
                  className={cx(
                    "rounded-full border px-3 py-1.5 text-xs font-semibold",
                    active.status === status
                      ? "border-gold bg-gold text-white"
                      : "border-line text-secondary hover:border-gold hover:text-foreground",
                  )}
                >
                  {status}
                </button>
              ))}
              <button type="button" className={cx(primaryButton, "ml-auto")} disabled={pending} onClick={() => void load()}>
                Refresh
              </button>
            </div>
          </div>
        ) : (
          <div className="grid min-h-[40dvh] place-items-center rounded-2xl border border-dashed border-line text-sm text-muted">
            Select a booking to review notes and references.
          </div>
        )}
      </div>
    </div>
  );
}
