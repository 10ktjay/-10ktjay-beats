"use client";

import { useId, useState, type FormEvent } from "react";
import { cx } from "@/lib/format";
import { formatSlotTime, isValidDate, normalizeWeeklyHours, WEEKDAYS, zonedDate, type CalendarSettings, type WeeklyHours } from "@/lib/studio/calendar";
import { studioFetch, usd } from "@/lib/studio/client";
import { MEETING_PLATFORMS, safeHttp, type StudioConfig } from "@/lib/studio/config";
import type { AdminOrderView } from "@/lib/studio/types";
import { PaymentBadge } from "@/components/studio/shared";
import { StudioOrderAdmin } from "@/components/admin/studio/studio-order-admin";
import {
  Check,
  dayLabel,
  Grid,
  inset,
  Loading,
  muted,
  Notice,
  parseWhole,
  Pill,
  same,
  saveButton,
  SaveRow,
  Section,
  smallButton,
  stamp,
  StatusLine,
  TextInput,
  useAction,
  useResource,
  type StudioTabProps,
} from "@/components/admin/studio/studio-admin-ui";

const ENDPOINT = "/api/admin/studio/calendar";
type Links = StudioConfig["defaultMeetingLinks"];
type CalendarData = {
  settings: CalendarSettings;
  configured: boolean;
  blocked: Array<{ date: string; note: string }>;
  orders: AdminOrderView[];
  defaultMeetingLinks: Links;
};
type Bucket = "upcoming" | "active" | "past";

const FALLBACK = "If the calendar is off or has no open times, clients can still book with a desired date, and you set the time afterward.";

function bucketOf(order: AdminOrderView, now: number): Bucket {
  if (order.paymentStatus === "cancelled" || order.paymentStatus === "pending") return "past";
  const end = Date.parse(order.sessionEnd ?? order.sessionStart ?? "");
  if (order.sessionStart && end >= now) return "upcoming";
  return order.group === "active" || order.group === "action" ? "active" : "past";
}

export function CalendarTab({ config, canEdit, saveConfig }: StudioTabProps) {
  const { data, error, now, reload, setData } = useResource<CalendarData>(ENDPOINT);
  // The open booking stays in its list while being edited, even if it is cancelled or moved.
  const [open, setOpen] = useState<{ id: string; bucket: Bucket } | null>(null);
  const [showPast, setShowPast] = useState(false);

  if (!data) return <Loading error={error} label="calendar" onRetry={() => void reload()} />;

  const post = async (body: Record<string, unknown>) => {
    const next = await studioFetch<CalendarData>(ENDPOINT, { body });
    setData(next);
    return next;
  };
  const update = (order: AdminOrderView) => setData((d) => ({ ...d, orders: d.orders.map((o) => (o.id === order.id ? order : o)) }));
  const inBucket = (bucket: Bucket) => data.orders.filter((o) => (open?.id === o.id ? open.bucket : bucketOf(o, now)) === bucket);

  const upcoming = inBucket("upcoming").sort((a, b) => Date.parse(a.sessionStart ?? "") - Date.parse(b.sessionStart ?? ""));
  const active = inBucket("active").sort((a, b) => Number(b.scheduleConflict) - Number(a.scheduleConflict));
  const past = inBucket("past");

  const list = (orders: AdminOrderView[], bucket: Bucket, empty: string) =>
    orders.length ? (
      <ul className="space-y-2">
        {orders.map((order) => (
          <BookingRow
            key={order.id}
            order={order}
            open={open?.id === order.id}
            onToggle={() => setOpen(open?.id === order.id ? null : { id: order.id, bucket })}
            onChanged={update}
          />
        ))}
      </ul>
    ) : (
      <p className={muted}>{empty}</p>
    );

  return (
    <div className="space-y-5">
      <Section
        title={`Upcoming sessions (${upcoming.length})`}
        description="All times are Eastern Time."
        actions={
          <button type="button" className={smallButton} onClick={() => void reload()}>
            Refresh
          </button>
        }
      >
        {error ? <StatusLine status={{ tone: "error", text: error }} /> : null}
        {list(upcoming, "upcoming", "No upcoming sessions scheduled.")}
      </Section>

      <Section title={`Other active bookings (${active.length})`} description="Paid bookings without an upcoming session.">
        {list(active, "active", "No other active bookings.")}
        {past.length ? (
          <div className="space-y-2 border-t border-white/10 pt-3">
            <button type="button" className={smallButton} aria-expanded={showPast} onClick={() => setShowPast((v) => !v)}>
              {showPast ? "Hide" : "Show"} completed & cancelled ({past.length})
            </button>
            {showPast ? list(past, "past", "") : null}
          </div>
        ) : null}
      </Section>

      <AvailabilityEditor settings={data.settings} configured={data.configured} onSave={(settings) => post({ action: "settings", settings })} />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <BlockedDates blocked={data.blocked} today={zonedDate(now)} post={post} />
        {canEdit("defaultMeetingLinks") ? (
          <MeetingLinks saved={config.defaultMeetingLinks ?? data.defaultMeetingLinks} save={(defaultMeetingLinks) => saveConfig({ defaultMeetingLinks })} />
        ) : null}
      </div>
    </div>
  );
}

function BookingRow({ order, open, onToggle, onChanged }: { order: AdminOrderView; open: boolean; onToggle: () => void; onChanged: (o: AdminOrderView) => void }) {
  const id = useId();
  const link = safeHttp(order.meetingUrl);
  const openNotes = order.notes.filter((n) => n.submitted && !n.resolved && n.authorRole === "client").length;
  return (
    <li className={cx("min-w-0 rounded-xl border bg-black/25", open ? "border-[#E11D2E]/50" : "border-white/[0.08]")}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className="flex w-full flex-wrap items-start gap-x-4 gap-y-2 p-3 text-left sm:p-4">
        <span className="block min-w-0 flex-1 basis-52">
          <span className="block text-sm font-semibold text-white">
            {order.sessionStart ? `${stamp(order.sessionStart)}${order.sessionEnd ? ` – ${formatSlotTime(order.sessionEnd)}` : ""}` : "No session time"}
          </span>
          {!order.sessionStart && order.desiredDate ? <span className="block text-xs text-[#A1A1AA]">Desired date: {dayLabel(order.desiredDate)}</span> : null}
        </span>
        <span className="block min-w-0 flex-1 basis-52">
          <span className="block text-sm font-semibold break-words text-white">{order.projectTitle || "Untitled"}</span>
          <span className="block text-xs break-words text-[#A1A1AA]">
            {order.clientName || order.clientEmail} · {order.packageName}
          </span>
          <span className="mt-0.5 block text-xs text-[#D4D4D8]">
            {order.meetingNeeded ? `Call: ${order.meetingPlatform || "platform TBD"} · ${link ? "link set" : "no link yet"}` : "No call"}
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          {order.scheduleConflict ? <Pill tone="warn">Needs rescheduling</Pill> : null}
          {openNotes ? <Pill tone="accent">{openNotes} open {openNotes === 1 ? "note" : "notes"}</Pill> : null}
          {order.balanceCents > 0 ? <Pill>{usd(order.balanceCents)} due</Pill> : null}
          <PaymentBadge status={order.paymentStatus} />
          <span className="text-xs font-semibold text-[#FF8FA3]">{open ? "Close" : "Manage"}</span>
        </span>
      </button>
      {order.meetingNeeded && link && !open ? (
        <p className="px-3 pb-3 text-xs sm:px-4">
          <a href={link} target="_blank" rel="noopener noreferrer" className="break-all text-[#FF8FA3] underline underline-offset-2">
            Join {order.meetingPlatform || "call"}: {link}
          </a>
        </p>
      ) : null}
      <div id={id} hidden={!open} className="border-t border-white/10 p-2 sm:p-4">
        {open ? <StudioOrderAdmin key={order.id} orderId={order.id} onChanged={onChanged} /> : null}
      </div>
    </li>
  );
}

const LIMITS = [
  { key: "minNoticeHours", label: "Minimum notice (hours)", min: 0, max: 720 },
  { key: "bufferMinutes", label: "Buffer between sessions (min)", min: 0, max: 480 },
  { key: "slotMinutes", label: "Slot length (min)", min: 15, max: 480 },
  { key: "horizonDays", label: "Booking window (days ahead)", min: 7, max: 180 },
] as const;

function toDraft(s: CalendarSettings) {
  return {
    enabled: s.enabled,
    weeklyHours: s.weeklyHours,
    minNoticeHours: String(s.minNoticeHours),
    bufferMinutes: String(s.bufferMinutes),
    slotMinutes: String(s.slotMinutes),
    horizonDays: String(s.horizonDays),
  };
}

function AvailabilityEditor({ settings, configured, onSave }: { settings: CalendarSettings; configured: boolean; onSave: (s: CalendarSettings) => Promise<CalendarData> }) {
  const saved = toDraft(settings);
  const [draft, setDraft] = useState(saved);
  const action = useAction();
  const setDay = (i: number, patch: Partial<WeeklyHours[number]>) =>
    setDraft((d) => ({ ...d, weeklyHours: d.weeklyHours.map((day, j) => (i === j ? { ...day, ...patch } : day)) }));

  function submit(e: FormEvent) {
    e.preventDefault();
    void action.run(async () => {
      const weeklyHours = normalizeWeeklyHours(draft.weeklyHours);
      if (!weeklyHours) throw new Error("Each open day needs an end time after its start time.");
      const next = { ...settings, enabled: draft.enabled, weeklyHours };
      for (const l of LIMITS) next[l.key] = parseWhole(draft[l.key], l.label, l.min, l.max);
      const result = await onSave(next);
      setDraft(toDraft(result.settings));
      return "Availability saved.";
    });
  }

  return (
    <Section title="Availability" description={FALLBACK}>
      {!configured ? <Notice tone="warn">Availability has not been saved yet, so clients currently book with a desired date. Save to turn the calendar on.</Notice> : null}
      <form onSubmit={submit} noValidate className="space-y-4">
        <Check label="Let clients pick a session time online" checked={draft.enabled} onChange={(enabled) => setDraft({ ...draft, enabled })} />
        <Grid cols={4}>
          {LIMITS.map((l) => (
            <TextInput
              key={l.key}
              label={l.label}
              type="number"
              min={l.min}
              max={l.max}
              step={1}
              hint={`${l.min}–${l.max}`}
              value={draft[l.key]}
              onChange={(v) => setDraft({ ...draft, [l.key]: v })}
            />
          ))}
        </Grid>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold text-white">Weekly hours (Eastern Time)</legend>
          {draft.weeklyHours.map((day, i) => (
            <div key={WEEKDAYS[i]} className="grid grid-cols-2 items-end gap-2 rounded-xl border border-white/[0.08] bg-black/25 p-3 sm:grid-cols-[9rem_minmax(0,12rem)_minmax(0,12rem)] sm:gap-4">
              <div className="col-span-2 sm:col-span-1 sm:pb-1">
                <Check label={WEEKDAYS[i]} checked={day.open} onChange={(open) => setDay(i, { open })} />
              </div>
              {day.open ? (
                <>
                  <TextInput label={`${WEEKDAYS[i].slice(0, 3)} opens`} type="time" value={day.start} onChange={(start) => setDay(i, { start })} />
                  <TextInput label={`${WEEKDAYS[i].slice(0, 3)} closes`} type="time" value={day.end} onChange={(end) => setDay(i, { end })} />
                </>
              ) : (
                <p className="col-span-2 text-sm text-[#A1A1AA] sm:pb-3">Closed</p>
              )}
            </div>
          ))}
        </fieldset>
        <SaveRow action={action} label="Save availability" disabled={configured && same(draft, saved)} />
      </form>
    </Section>
  );
}

function BlockedDates({ blocked, today, post }: { blocked: CalendarData["blocked"]; today: string; post: (body: Record<string, unknown>) => Promise<CalendarData> }) {
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const action = useAction();

  function submit(e: FormEvent) {
    e.preventDefault();
    void action.run(async () => {
      if (!isValidDate(date)) throw new Error("Pick a valid date.");
      if (date < today) throw new Error("Pick today or a later date.");
      await post({ action: "block", date, note: note.trim() });
      setDate("");
      setNote("");
      return `${dayLabel(date)} is blocked.`;
    });
  }

  return (
    <Section title="Blocked dates" description="Clients cannot pick times on blocked dates. Sessions already booked stay on the calendar.">
      <form onSubmit={submit} noValidate className="space-y-3">
        <Grid>
          <TextInput label="Date to block" type="date" min={today} value={date} onChange={setDate} />
          <TextInput label="Note (optional)" maxLength={200} placeholder="Vacation, holiday…" value={note} onChange={setNote} />
        </Grid>
        <button type="submit" className={saveButton} disabled={action.busy}>
          Block date
        </button>
      </form>
      <StatusLine status={action.status} />
      {blocked.length ? (
        <ul className="space-y-2">
          {blocked.map((b) => (
            <li key={b.date} className={cx(inset, "flex flex-wrap items-center justify-between gap-2")}>
              <div className="min-w-0 flex-1 basis-40">
                <p className="text-sm font-semibold text-white">{dayLabel(b.date)}</p>
                {b.note ? <p className="text-xs break-words text-[#A1A1AA]">{b.note}</p> : null}
              </div>
              <button
                type="button"
                className={smallButton}
                disabled={action.busy}
                aria-label={`Unblock ${dayLabel(b.date)}`}
                onClick={() =>
                  void action.run(async () => {
                    await post({ action: "unblock", date: b.date });
                    return `${dayLabel(b.date)} is unblocked.`;
                  })
                }
              >
                Unblock
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={muted}>No upcoming blocked dates.</p>
      )}
    </Section>
  );
}

function cleanLinks(links: Links): Links {
  const out: Links = {};
  for (const p of MEETING_PLATFORMS) {
    const v = links[p]?.trim();
    if (v) out[p] = v;
  }
  return out;
}

function MeetingLinks({ saved, save }: { saved: Links; save: (links: Links) => Promise<Partial<StudioConfig>> }) {
  const [draft, setDraft] = useState<Links>(saved);
  const action = useAction();

  function submit(e: FormEvent) {
    e.preventDefault();
    void action.run(async () => {
      const next = cleanLinks(draft);
      for (const p of MEETING_PLATFORMS) {
        if (next[p] && !safeHttp(next[p])) throw new Error(`${p} link must start with https://.`);
      }
      const result = await save(next);
      setDraft(result.defaultMeetingLinks ?? {});
      return "Default meeting links saved.";
    });
  }

  return (
    <Section title="Default meeting links" description="Added automatically when a client books a call on that platform. Existing bookings keep their link.">
      <form onSubmit={submit} noValidate className="space-y-3">
        {MEETING_PLATFORMS.map((p) => (
          <TextInput key={p} label={`${p} link`} type="url" placeholder="https://" maxLength={1000} value={draft[p] ?? ""} onChange={(v) => setDraft({ ...draft, [p]: v })} />
        ))}
        <SaveRow action={action} label="Save meeting links" disabled={same(cleanLinks(draft), cleanLinks(saved))} />
      </form>
    </Section>
  );
}
