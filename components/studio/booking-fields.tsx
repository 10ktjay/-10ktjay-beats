"use client";

import { useEffect, useState } from "react";
import { cx } from "@/lib/format";
import { formatPromoLabel, type AppliedPromo } from "@/lib/promo";
import type { ServiceAgreement } from "@/lib/studio/agreement";
import { addDays, formatDay, formatSession, STUDIO_TZ, weekdayOf, type CalendarDay, type DayState } from "@/lib/studio/calendar";
import { errorText, studioFetch } from "@/lib/studio/client";
import { AGREEMENT_CHECKBOX, AGREEMENT_TITLE, bookingDiscountCents, MEETING_PLATFORMS } from "@/lib/studio/config";
import { AgreementBody } from "@/components/studio/agreement-body";
import { smallButton } from "@/components/studio/shared";
import { Field, inputClass } from "@/components/ui";

export type Schedule = { start: string; meetingNeeded: boolean; platform: string; note: string };
export const EMPTY_SCHEDULE: Schedule = { start: "", meetingNeeded: false, platform: "", note: "" };
export type CalendarStatus = "loading" | "ready" | "off";

const panel = "mt-5 rounded-2xl border border-white/10 bg-black/30 p-4 backdrop-blur-xl sm:p-5";
const DAY_LABEL: Record<DayState, string> = { open: "available", closed: "closed", blocked: "unavailable", booked: "fully booked", unavailable: "unavailable" };

const PAGE_DAYS = 35;

/** "December 2026 – January 2027" for a rolling window. */
function rangeLabel(from: string, to: string) {
  const f = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o }).format(new Date(`${d}T12:00:00Z`));
  const full = { month: "long", year: "numeric" } as const;
  if (from.slice(0, 7) === to.slice(0, 7)) return f(from, full);
  return `${f(from, from.slice(0, 4) === to.slice(0, 4) ? { month: "long" } : full)} – ${f(to, full)}`;
}

export function SchedulePicker({
  value,
  onChange,
  onStatus,
  reloadKey,
}: {
  value: Schedule;
  onChange: (next: Schedule) => void;
  onStatus: (status: CalendarStatus) => void;
  reloadKey: number;
}) {
  const [days, setDays] = useState<CalendarDay[] | null>(null);
  const [tz, setTz] = useState(STUDIO_TZ);
  const [day, setDay] = useState("");
  const [page, setPage] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const timer = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 8000));
    Promise.race([studioFetch<{ available: boolean; timezone: string; days: CalendarDay[] }>("/api/studio/availability"), timer])
      .then((data) => {
        if (!active) return;
        const ready = data.available && data.days.length > 0;
        setDays(ready ? data.days : []);
        setTz(data.timezone || STUDIO_TZ);
        onStatus(ready ? "ready" : "off");
      })
      .catch(() => {
        if (!active) return;
        setDays([]);
        onStatus("off");
      });
    return () => {
      active = false;
    };
  }, [reloadKey, onStatus]);

  const set = (patch: Partial<Schedule>) => onChange({ ...value, ...patch });
  const ready = Boolean(days?.length);
  const list = days ?? [];
  // Rolling five-week pages, so the next open dates show even at the end of a month.
  const byDate = new Map(list.map((d) => [d.date, d]));
  const first = list[0]?.date ?? "2027-01-03";
  const lastDate = list[list.length - 1]?.date ?? first;
  const origin = addDays(first, -weekdayOf(first));
  const indexOf = (d: string) => Math.round((Date.parse(d) - Date.parse(origin)) / 86400_000);
  const pages = Math.floor(indexOf(lastDate) / PAGE_DAYS) + 1;
  const firstOpen = list.find((d) => d.state === "open")?.date ?? first;
  const shown = Math.min(page ?? Math.floor(indexOf(firstOpen) / PAGE_DAYS), pages - 1);
  const cells: CalendarDay[] = Array.from({ length: PAGE_DAYS }, (_, i) => {
    const date = addDays(origin, shown * PAGE_DAYS + i);
    return byDate.get(date) ?? { date, state: "unavailable", slots: [] };
  });
  const visible = cells.filter((d) => byDate.has(d.date));
  const selectedDay = list.find((d) => d.date === day && d.slots.length);

  return (
    <section className={panel} aria-labelledby="schedule-heading" data-schedule>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="schedule-heading" className="font-display text-lg font-semibold text-white">Pick a date &amp; time</h3>
        <p className="text-xs text-[#CBD5E1]">All times Eastern ({tz})</p>
      </div>

      {days === null ? <p className="mt-3 text-sm text-[#A1A1AA]" role="status">Loading availability…</p> : null}
      {days !== null && !ready ? (
        <p className="mt-2 text-sm text-[#CBD5E1]" role="status">
          Online scheduling isn&apos;t available right now. You can still book with a desired delivery date, and the studio will confirm timing by email.
        </p>
      ) : null}

      {ready ? (
        <>
          <p className="mt-1 text-sm text-[#CBD5E1]">
            {value.meetingNeeded ? "Choose a time for your call." : "Optional. Reserve a session time, or skip this and use a desired delivery date."}
          </p>
          <div className="mt-4 grid gap-5 md:grid-cols-[minmax(0,22rem)_1fr]">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <button type="button" className={smallButton} aria-label="Earlier dates" disabled={shown <= 0} onClick={() => setPage(shown - 1)}>‹</button>
                <p className="px-2 text-center text-sm font-semibold text-white" aria-live="polite">{visible.length ? rangeLabel(visible[0].date, visible[visible.length - 1].date) : ""}</p>
                <button type="button" className={smallButton} aria-label="Later dates" disabled={shown >= pages - 1} onClick={() => setPage(shown + 1)}>›</button>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center">
                {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                  <span key={i} className="py-1 text-[11px] font-semibold text-[#A1A1AA]" aria-hidden="true">{d}</span>
                ))}
                {cells.map((d) => {
                  const open = d.state === "open";
                  const on = d.date === day;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      disabled={!open}
                      data-date={d.date}
                      data-state={d.state}
                      aria-pressed={on}
                      aria-label={`${formatDay(d.date)}, ${DAY_LABEL[d.state]}`}
                      title={DAY_LABEL[d.state]}
                      onClick={() => {
                        setDay(d.date);
                        if (value.start && !d.slots.some((s) => s.start === value.start)) set({ start: "" });
                      }}
                      className={cx(
                        "aspect-square rounded-lg border text-sm transition",
                        on
                          ? "border-[#E11D2E] bg-[#E11D2E] font-bold text-white"
                          : open
                            ? "border-white/20 bg-white/[0.08] font-semibold text-white hover:border-[#E11D2E]"
                            : "cursor-not-allowed border-transparent text-white/25",
                        !open && (d.state === "blocked" || d.state === "booked") && "line-through",
                      )}
                    >
                      {Number(d.date.slice(8))}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-[#A1A1AA]">Grayed-out dates are closed, blocked, or fully booked.</p>
            </div>
            <div>
              {selectedDay ? (
                <>
                  <p className="mb-2 text-sm font-semibold text-white">{formatDay(selectedDay.date)}</p>
                  <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-4" role="group" aria-label="Available times">
                    {selectedDay.slots.map((slot) => {
                      const on = slot.start === value.start;
                      return (
                        <button
                          key={slot.start}
                          type="button"
                          data-slot={slot.start}
                          disabled={slot.state !== "open"}
                          aria-pressed={on}
                          onClick={() => set({ start: on ? "" : slot.start })}
                          className={cx(
                            "min-h-10 rounded-lg border px-2 py-1.5 text-xs font-semibold transition",
                            on
                              ? "border-[#E11D2E] bg-[#E11D2E] text-white"
                              : slot.state === "open"
                                ? "border-white/20 bg-white/[0.06] text-white hover:border-[#E11D2E]"
                                : "cursor-not-allowed border-white/5 text-white/30 line-through",
                          )}
                        >
                          {slot.label}
                          {slot.state !== "open" ? <span className="sr-only"> booked</span> : null}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="grid h-full min-h-20 place-items-center rounded-xl border border-dashed border-white/15 p-4 text-center text-sm text-[#A1A1AA]">
                  Select a date to see open times.
                </p>
              )}
              {value.start ? (
                <p className="mt-3 text-sm text-white" aria-live="polite">
                  Selected: <strong>{formatSession(value.start, tz)}</strong>{" "}
                  <button type="button" className="ml-1 text-xs text-[#CBD5E1] underline" onClick={() => set({ start: "" })}>Clear</button>
                </p>
              ) : null}
            </div>
          </div>
        </>
      ) : null}

      <div className="mt-4 border-t border-white/10 pt-4">
        <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold text-white">
          <input id="meeting-needed" type="checkbox" role="switch" checked={value.meetingNeeded} onChange={(e) => set({ meetingNeeded: e.target.checked })} className="h-5 w-5 accent-[#E11D2E]" />
          Want to hop on a quick call?
        </label>
        {value.meetingNeeded ? (
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label="Call platform" htmlFor="meeting-platform" hint="We'll email the meeting link with your confirmation or before the session.">
              <select id="meeting-platform" className={inputClass} value={value.platform} onChange={(e) => set({ platform: e.target.value })}>
                <option value="">Choose a platform</option>
                {MEETING_PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </Field>
            <Field label="Note for the call (optional)" htmlFor="meeting-note">
              <textarea id="meeting-note" rows={2} maxLength={1000} className={inputClass} value={value.note} onChange={(e) => set({ note: e.target.value })} placeholder={value.platform === "Phone" ? "Best number to reach you and what to cover" : "What would you like to cover?"} />
            </Field>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function BookingPromoField({ promo, baseCents, onChange }: { promo: AppliedPromo | null; baseCents: number; onChange: (promo: AppliedPromo | null) => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function apply() {
    if (!code.trim()) return;
    setBusy(true);
    setError("");
    try {
      const data = await studioFetch<{ promo: AppliedPromo }>("/api/studio/promo", { body: { code } });
      if (bookingDiscountCents(baseCents, data.promo) <= 0) throw new Error("That promo code gives no discount on this package.");
      onChange(data.promo);
      setCode("");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 max-w-md">
      {promo ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-white">
          <span className="rounded-full border border-[#E11D2E]/45 bg-[#E11D2E]/15 px-3 py-1 font-semibold">{promo.code} · {formatPromoLabel(promo)}</span>
          <button type="button" className="text-xs text-[#CBD5E1] underline" onClick={() => onChange(null)}>Remove</button>
          <span className="w-full text-xs text-[#A1A1AA]">Applies to the package price. Add-ons are charged in full.</span>
        </p>
      ) : (
        <Field label="Promo code (optional)" htmlFor="booking-promo">
          <div className="flex gap-2">
            <input
              id="booking-promo"
              className={inputClass}
              value={code}
              autoComplete="off"
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void apply();
                }
              }}
            />
            <button type="button" className={smallButton} disabled={busy || !code.trim()} onClick={() => void apply()}>{busy ? "Checking…" : "Apply"}</button>
          </div>
        </Field>
      )}
      {error ? <p role="alert" className="mt-1.5 text-xs text-[#FF8FA3]">{error}</p> : null}
    </div>
  );
}

export function AgreementSigner({
  agreement,
  accepted,
  signature,
  onAccepted,
  onSignature,
}: {
  agreement: ServiceAgreement;
  accepted: boolean;
  signature: string;
  onAccepted: (v: boolean) => void;
  onSignature: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className={panel} aria-label={AGREEMENT_TITLE} data-agreement>
      <h3 className="font-display text-base font-semibold text-white">
        {agreement.title || AGREEMENT_TITLE} <span className="ml-1 text-xs font-normal whitespace-nowrap text-[#A1A1AA]">Version {agreement.version}</span>
      </h3>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" aria-expanded={open} aria-controls="agreement-text" onClick={() => setOpen(!open)} className={cx(smallButton, "gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D2E]")}>
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" className={cx("h-3.5 w-3.5 transition-transform motion-reduce:transition-none", open && "rotate-180")}>
            <path d="M3.5 6l4.5 4.5L12.5 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {open ? "Hide agreement" : "Read agreement"}
        </button>
        <a href={`/agreement?v=${encodeURIComponent(agreement.version)}`} target="_blank" rel="noopener noreferrer" className="text-xs text-[#CBD5E1] underline underline-offset-2">
          Open full agreement
        </a>
      </div>
      <div id="agreement-text" hidden={!open} tabIndex={0} role="region" aria-label="Agreement text" className="mt-3 max-h-64 overflow-y-auto rounded-xl border border-white/10 bg-black/40 p-4">
        <AgreementBody body={agreement.body} />
      </div>
      <label className="mt-4 flex items-start gap-3 text-sm leading-6 text-white">
        <input id="agreement-accept" type="checkbox" required checked={accepted} onChange={(e) => onAccepted(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#E11D2E]" />
        <span>{AGREEMENT_CHECKBOX}</span>
      </label>
      <div className="mt-4 max-w-md">
        <Field label="Full Legal Name / E-Signature" htmlFor="agreement-signature" hint="Typing your name signs this agreement electronically. We record the time, IP address, and browser.">
          <input id="agreement-signature" required autoComplete="off" maxLength={120} className={cx(inputClass, "font-serif text-lg italic sm:text-lg")} value={signature} onChange={(e) => onSignature(e.target.value)} placeholder="Type your full legal name" />
        </Field>
      </div>
    </section>
  );
}
