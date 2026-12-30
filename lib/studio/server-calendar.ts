import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildAvailability,
  DEFAULT_CALENDAR,
  normalizeWeeklyHours,
  STUDIO_TZ,
  zonedDate,
  type BusyRange,
  type CalendarDay,
  type CalendarSettings,
} from "@/lib/studio/calendar";
import { logError } from "@/lib/studio/server-config";

export const HOLD_MINUTES = 32;

type SlotRow = { order_id: string; starts_at: string; ends_at: string; blocked_until: string; status: string; hold_expires_at: string | null };

export async function loadCalendarSettings(admin: SupabaseClient): Promise<CalendarSettings | null> {
  const { data, error } = await admin.from("booking_calendar_settings").select("*").eq("id", "main").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const weeklyHours = normalizeWeeklyHours(data.weekly_hours);
  if (!weeklyHours) return null;
  return {
    enabled: data.enabled !== false,
    timezone: STUDIO_TZ,
    weeklyHours,
    minNoticeHours: Number(data.min_notice_hours ?? DEFAULT_CALENDAR.minNoticeHours),
    bufferMinutes: Number(data.buffer_minutes ?? DEFAULT_CALENDAR.bufferMinutes),
    slotMinutes: Number(data.slot_minutes ?? DEFAULT_CALENDAR.slotMinutes),
    horizonDays: Number(data.horizon_days ?? DEFAULT_CALENDAR.horizonDays),
  };
}

export async function loadBlockedDates(admin: SupabaseClient, from: string) {
  const { data, error } = await admin
    .from("booking_blocked_dates")
    .select("blocked_date,note")
    .gte("blocked_date", from)
    .order("blocked_date", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({ date: String(row.blocked_date), note: String(row.note ?? "") }));
}

async function loadBusy(admin: SupabaseClient, now: number, ignoreOrderId?: string): Promise<BusyRange[]> {
  const { data, error } = await admin
    .from("booking_slots")
    .select("order_id,starts_at,ends_at,blocked_until,status,hold_expires_at")
    .in("status", ["held", "confirmed"])
    .gte("blocked_until", new Date(now - 86400_000).toISOString())
    .limit(2000);
  if (error) throw new Error(error.message);
  return ((data ?? []) as SlotRow[])
    .filter((row) => row.order_id !== ignoreOrderId)
    .filter((row) => row.status === "confirmed" || (row.hold_expires_at && Date.parse(row.hold_expires_at) > now))
    .map((row) => ({ start: Date.parse(row.starts_at), end: Date.parse(row.blocked_until) }));
}

export type Availability =
  | { available: true; settings: CalendarSettings; days: CalendarDay[] }
  | { available: false; reason: "disabled" | "empty" | "error" };

/** Never throws. Any outage or empty schedule reports unavailable so booking continues without a slot. */
export async function loadAvailability(
  admin: SupabaseClient | null,
  options: { ignoreOrderId?: string; now?: number } = {},
): Promise<Availability> {
  if (!admin) return { available: false, reason: "error" };
  try {
    const now = options.now ?? Date.now();
    const settings = await loadCalendarSettings(admin);
    if (!settings) return { available: false, reason: "empty" };
    if (!settings.enabled) return { available: false, reason: "disabled" };
    if (!settings.weeklyHours.some((day) => day.open)) return { available: false, reason: "empty" };
    const [blocked, busy] = await Promise.all([
      loadBlockedDates(admin, zonedDate(now, settings.timezone)),
      loadBusy(admin, now, options.ignoreOrderId),
    ]);
    const days = buildAvailability({ settings, blocked: new Set(blocked.map((b) => b.date)), busy, now });
    if (!days.some((day) => day.state === "open")) return { available: false, reason: "empty" };
    return { available: true, settings, days };
  } catch (err) {
    logError("availability", err);
    return { available: false, reason: "error" };
  }
}

export function findOpenSlot(days: CalendarDay[], start: string) {
  const target = Date.parse(start);
  if (!Number.isFinite(target)) return null;
  for (const day of days) {
    for (const slot of day.slots) {
      if (Date.parse(slot.start) === target) return slot.state === "open" ? { ...slot, date: day.date } : null;
    }
  }
  return null;
}

async function releaseExpiredHolds(admin: SupabaseClient) {
  await admin
    .from("booking_slots")
    .update({ status: "released", updated_at: new Date().toISOString() })
    .eq("status", "held")
    .lt("hold_expires_at", new Date().toISOString());
}

export type ReserveResult = "ok" | "conflict" | "error";

/** The exclusion constraint on booking_slots is the final word on overlaps. */
export async function reserveSlot(
  admin: SupabaseClient,
  input: { orderId: string; start: string; end: string; bufferMinutes: number; status: "held" | "confirmed" },
): Promise<ReserveResult> {
  try {
    await releaseExpiredHolds(admin);
    const now = Date.now();
    const { error } = await admin.from("booking_slots").upsert(
      {
        order_id: input.orderId,
        starts_at: input.start,
        ends_at: input.end,
        blocked_until: new Date(Date.parse(input.end) + input.bufferMinutes * 60_000).toISOString(),
        status: input.status,
        hold_expires_at: input.status === "held" ? new Date(now + HOLD_MINUTES * 60_000).toISOString() : null,
        updated_at: new Date(now).toISOString(),
      },
      { onConflict: "order_id" },
    );
    if (!error) return "ok";
    if (error.code === "23P01" || error.code === "23505" || /exclusion|conflict|overlap/i.test(error.message)) return "conflict";
    logError("reserve", error.message);
    return "error";
  } catch (err) {
    logError("reserve", err);
    return "error";
  }
}

export async function confirmSlot(admin: SupabaseClient, orderId: string, start: string, end: string): Promise<ReserveResult> {
  const { data, error } = await admin
    .from("booking_slots")
    .update({ status: "confirmed", hold_expires_at: null, updated_at: new Date().toISOString() })
    .eq("order_id", orderId)
    .in("status", ["held", "confirmed"])
    .select("id");
  if (error) {
    logError("confirm-slot", error.message);
    return "error";
  }
  if (data?.length) return "ok";
  const settings = await loadCalendarSettings(admin).catch(() => null);
  return reserveSlot(admin, {
    orderId,
    start,
    end,
    bufferMinutes: settings?.bufferMinutes ?? DEFAULT_CALENDAR.bufferMinutes,
    status: "confirmed",
  });
}

export async function releaseSlot(admin: SupabaseClient, orderId: string, onlyHeld = false) {
  let query = admin
    .from("booking_slots")
    .update({ status: "released", hold_expires_at: null, updated_at: new Date().toISOString() })
    .eq("order_id", orderId);
  if (onlyHeld) query = query.eq("status", "held");
  const { error } = await query;
  if (error) logError("release-slot", error.message);
  return !error;
}
