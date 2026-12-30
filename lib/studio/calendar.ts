export const STUDIO_TZ = "America/New_York";

export type DayHours = { open: boolean; start: string; end: string };
/** Index 0 = Sunday. */
export type WeeklyHours = DayHours[];

export type CalendarSettings = {
  enabled: boolean;
  timezone: string;
  weeklyHours: WeeklyHours;
  minNoticeHours: number;
  bufferMinutes: number;
  slotMinutes: number;
  horizonDays: number;
};

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const weekday: DayHours = { open: true, start: "12:00", end: "20:00" };
export const DEFAULT_WEEKLY_HOURS: WeeklyHours = [
  { open: false, start: "12:00", end: "18:00" },
  weekday,
  weekday,
  weekday,
  weekday,
  weekday,
  { open: true, start: "12:00", end: "18:00" },
];

export const DEFAULT_CALENDAR: CalendarSettings = {
  enabled: true,
  timezone: STUDIO_TZ,
  weeklyHours: DEFAULT_WEEKLY_HOURS,
  minNoticeHours: 24,
  bufferMinutes: 30,
  slotMinutes: 30,
  horizonDays: 60,
};

export type SlotState = "open" | "booked";
export type CalendarSlot = { start: string; end: string; label: string; state: SlotState };
export type DayState = "open" | "closed" | "blocked" | "booked" | "unavailable";
export type CalendarDay = { date: string; state: DayState; slots: CalendarSlot[] };
export type BusyRange = { start: number; end: number };

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function minutesOf(time: string) {
  const m = TIME_RE.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}

export function normalizeWeeklyHours(raw: unknown): WeeklyHours | null {
  if (!Array.isArray(raw) || raw.length !== 7) return null;
  const out: WeeklyHours = [];
  for (const item of raw) {
    const r = (item ?? {}) as Record<string, unknown>;
    const start = String(r.start ?? "");
    const end = String(r.end ?? "");
    const open = r.open === true;
    const valid = TIME_RE.test(start) && TIME_RE.test(end) && minutesOf(end) > minutesOf(start);
    if (open && !valid) return null;
    out.push(valid ? { open, start, end } : { open: false, start: "12:00", end: "18:00" });
  }
  return out;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();
function zonedParts(ms: number, tz: string) {
  let f = partsFormatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormatters.set(tz, f);
  }
  const p: Record<string, number> = {};
  for (const part of f.formatToParts(new Date(ms))) if (part.type !== "literal") p[part.type] = Number(part.value);
  return { y: p.year, mo: p.month, d: p.day, h: p.hour, mi: p.minute, s: p.second };
}

function offsetMs(ms: number, tz: string) {
  const p = zonedParts(ms, tz);
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}

/** Wall-clock time in `tz` to epoch ms. */
export function zonedToUtc(date: string, minutes: number, tz = STUDIO_TZ) {
  const [y, mo, d] = date.split("-").map(Number);
  const wall = Date.UTC(y, mo - 1, d, 0, minutes);
  let guess = wall - offsetMs(wall, tz);
  guess = wall - offsetMs(guess, tz);
  return guess;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function zonedDate(ms: number, tz = STUDIO_TZ) {
  const p = zonedParts(ms, tz);
  return `${p.y}-${pad(p.mo)}-${pad(p.d)}`;
}

export function zonedTime(ms: number, tz = STUDIO_TZ) {
  const p = zonedParts(ms, tz);
  return `${pad(p.h)}:${pad(p.mi)}`;
}

export function addDays(date: string, days: number) {
  const [y, mo, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d + days)).toISOString().slice(0, 10);
}

export function weekdayOf(date: string) {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

export function isValidDate(date: string) {
  return DATE_RE.test(date) && !Number.isNaN(Date.parse(`${date}T12:00:00Z`)) && addDays(date, 0) === date;
}

export function formatSlotTime(iso: string | number, tz = STUDIO_TZ) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(
    new Date(iso),
  );
}

export function formatSession(iso: string | number, tz = STUDIO_TZ) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));
}

export function formatDay(date: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).format(
    new Date(`${date}T12:00:00Z`),
  );
}

export function buildAvailability(input: {
  settings: CalendarSettings;
  blocked: Set<string>;
  /** Busy ranges already include their trailing buffer. */
  busy: BusyRange[];
  now: number;
  onlyDate?: string;
}): CalendarDay[] {
  const { settings, blocked, busy, now } = input;
  const tz = settings.timezone || STUDIO_TZ;
  const earliest = now + settings.minNoticeHours * 3600_000;
  const today = zonedDate(now, tz);
  const last = addDays(today, settings.horizonDays);
  const dates = input.onlyDate
    ? [input.onlyDate]
    : Array.from({ length: settings.horizonDays + 1 }, (_, i) => addDays(today, i));
  const slotMs = settings.slotMinutes * 60_000;
  const bufferMs = settings.bufferMinutes * 60_000;

  return dates.map((date) => {
    if (date < today || date > last) return { date, state: "unavailable", slots: [] };
    if (blocked.has(date)) return { date, state: "blocked", slots: [] };
    const hours = settings.weeklyHours[weekdayOf(date)];
    if (!hours?.open) return { date, state: "closed", slots: [] };
    const slots: CalendarSlot[] = [];
    for (let m = minutesOf(hours.start); m + settings.slotMinutes <= minutesOf(hours.end); m += settings.slotMinutes) {
      const start = zonedToUtc(date, m, tz);
      if (start < earliest) continue;
      const end = start + slotMs;
      const taken = busy.some((range) => start < range.end && end + bufferMs > range.start);
      slots.push({
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        label: formatSlotTime(start, tz),
        state: taken ? "booked" : "open",
      });
    }
    if (!slots.length) return { date, state: "unavailable", slots };
    return { date, state: slots.some((s) => s.state === "open") ? "open" : "booked", slots };
  });
}

/* ---------- Add to calendar ---------- */

export type CalendarEvent = {
  uid: string;
  title: string;
  description: string;
  location: string;
  start: string;
  end: string;
  timezone: string;
  sequence?: number;
  cancelled?: boolean;
  organizer?: string;
  attendee?: string;
};

export function sessionEvent(input: {
  orderId: string;
  projectTitle: string;
  packageName: string;
  start: string;
  end: string;
  timezone?: string;
  meetingNeeded: boolean;
  meetingPlatform?: string | null;
  meetingUrl?: string | null;
  meetingNote?: string | null;
  sequence?: number;
  cancelled?: boolean;
}): CalendarEvent {
  const url = input.meetingUrl || "";
  const platform = input.meetingPlatform || "";
  const lines = [`${input.packageName} with 10K UNDERGROUNDMIX`, `Project: ${input.projectTitle}`];
  if (input.meetingNeeded) {
    lines.push(`Call: ${platform || "To be confirmed"}`);
    lines.push(url ? `Join: ${url}` : "Meeting link will be sent before the session.");
    if (input.meetingNote) lines.push(`Note: ${input.meetingNote}`);
  }
  return {
    uid: `booking-${input.orderId}@10kundergroundmix.com`,
    title: `10K Studio · ${input.projectTitle}`,
    description: lines.join("\n"),
    location: url || (input.meetingNeeded ? platform : "10K UNDERGROUNDMIX"),
    start: input.start,
    end: input.end,
    timezone: input.timezone || STUDIO_TZ,
    sequence: input.sequence ?? 0,
    cancelled: input.cancelled,
  };
}

function utcStamp(iso: string | number) {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function localStamp(iso: string, tz: string) {
  const p = zonedParts(Date.parse(iso), tz);
  return `${p.y}${pad(p.mo)}${pad(p.d)}T${pad(p.h)}${pad(p.mi)}${pad(p.s)}`;
}

function icsText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
}

function fold(line: string) {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const len = encoder.encode(ch).length;
    if (size + len > 75) {
      out.push(current);
      current = " ";
      size = 1;
    }
    current += ch;
    size += len;
  }
  out.push(current);
  return out.join("\r\n");
}

const NY_VTIMEZONE = [
  "BEGIN:VTIMEZONE",
  "TZID:America/New_York",
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:-0500",
  "TZOFFSETTO:-0400",
  "TZNAME:EDT",
  "DTSTART:19700308T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:-0400",
  "TZOFFSETTO:-0500",
  "TZNAME:EST",
  "DTSTART:19701101T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];

export function buildIcs(event: CalendarEvent, now = Date.now()) {
  const ny = event.timezone === STUDIO_TZ;
  const when = (key: string, iso: string) => (ny ? `${key};TZID=${STUDIO_TZ}:${localStamp(iso, STUDIO_TZ)}` : `${key}:${utcStamp(iso)}`);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//10K UNDERGROUNDMIX//Studio Booking//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${event.cancelled ? "CANCEL" : "PUBLISH"}`,
    ...(ny ? NY_VTIMEZONE : []),
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `SEQUENCE:${event.sequence ?? 0}`,
    `DTSTAMP:${utcStamp(now)}`,
    when("DTSTART", event.start),
    when("DTEND", event.end),
    `SUMMARY:${icsText(event.title)}`,
    `DESCRIPTION:${icsText(event.description)}`,
    event.location ? `LOCATION:${icsText(event.location)}` : "",
    /^https?:\/\//i.test(event.location) ? `URL:${event.location.replace(/[\r\n]/g, "")}` : "",
    `STATUS:${event.cancelled ? "CANCELLED" : "CONFIRMED"}`,
    event.cancelled && event.organizer ? `ORGANIZER;CN=10K UNDERGROUNDMIX:mailto:${event.organizer}` : "",
    event.cancelled && event.attendee ? `ATTENDEE;ROLE=REQ-PARTICIPANT:mailto:${event.attendee}` : "",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

export function calendarLinks(event: CalendarEvent, icsUrl: string) {
  const google = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${utcStamp(event.start)}/${utcStamp(event.end)}`,
    details: event.description,
    location: event.location,
    ctz: event.timezone,
  });
  const outlook = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: event.title,
    startdt: new Date(event.start).toISOString(),
    enddt: new Date(event.end).toISOString(),
    body: event.description,
    location: event.location,
  });
  return {
    google: `https://calendar.google.com/calendar/render?${google}`,
    apple: icsUrl,
    outlook: `https://outlook.live.com/calendar/0/deeplink/compose?${outlook}`,
    outlookIcs: icsUrl,
    other: icsUrl,
  };
}
