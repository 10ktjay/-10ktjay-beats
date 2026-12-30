import type { SupabaseClient } from "@supabase/supabase-js";
import { writeAuditLog } from "@/lib/audit-log";
import { DEFAULT_CALENDAR, isValidDate, normalizeWeeklyHours, STUDIO_TZ, zonedDate } from "@/lib/studio/calendar";
import { loadRelated, toAdminView } from "@/lib/studio/orders";
import { readBody, text, withAdmin } from "@/lib/studio/route";
import { loadBlockedDates, loadCalendarSettings } from "@/lib/studio/server-calendar";
import { fail, loadStudioConfig, ok } from "@/lib/studio/server-config";
import type { StudioOrderRow } from "@/lib/studio/types";

async function payload(admin: SupabaseClient) {
  const [settings, blocked, orders, upcoming, config] = await Promise.all([
    loadCalendarSettings(admin),
    loadBlockedDates(admin, zonedDate(Date.now())),
    admin.from("studio_orders").select("*").in("payment_status", ["deposit_paid", "paid_in_full", "cancelled"]).order("created_at", { ascending: false }).limit(150),
    // Upcoming sessions always show, however many newer orders exist.
    admin.from("studio_orders").select("*").in("payment_status", ["deposit_paid", "paid_in_full"]).gte("session_end", new Date().toISOString()).order("session_start", { ascending: true }).limit(150),
    loadStudioConfig(admin),
  ]);
  if (orders.error || upcoming.error) throw new Error((orders.error ?? upcoming.error)!.message);
  const rows = [...((orders.data ?? []) as StudioOrderRow[])];
  const seen = new Set(rows.map((r) => r.order_id));
  for (const row of (upcoming.data ?? []) as StudioOrderRow[]) if (!seen.has(row.order_id)) rows.push(row);
  const related = await loadRelated(admin, rows.map((r) => r.order_id));
  return {
    settings: settings ?? DEFAULT_CALENDAR,
    configured: Boolean(settings),
    blocked,
    orders: await Promise.all(rows.map((row) => toAdminView(admin, row, related))),
    defaultMeetingLinks: config.defaultMeetingLinks,
  };
}

const int = (value: unknown, min: number, max: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

export async function GET() {
  return withAdmin("promos_orders", async ({ admin }) => ok(await payload(admin)));
}

export async function POST(request: Request) {
  return withAdmin("promos_orders", async ({ admin, profile }) => {
    const body = await readBody(request);
    let after: unknown;
    if (body.action === "settings") {
      const s = (body.settings ?? {}) as Record<string, unknown>;
      const hours = normalizeWeeklyHours(s.weeklyHours);
      if (!hours) return fail("Each open day needs an end time after its start time.");
      const row = {
        id: "main",
        enabled: s.enabled !== false,
        timezone: STUDIO_TZ,
        weekly_hours: hours,
        min_notice_hours: int(s.minNoticeHours, 0, 720),
        buffer_minutes: int(s.bufferMinutes, 0, 480),
        slot_minutes: int(s.slotMinutes, 15, 480),
        horizon_days: int(s.horizonDays, 7, 180),
        updated_at: new Date().toISOString(),
      };
      if (Object.values(row).some((v) => v === null)) return fail("Check the ranges: notice 0–720h, buffer 0–480m, slot 15–480m, window 7–180 days.");
      const { error } = await admin.from("booking_calendar_settings").upsert(row, { onConflict: "id" });
      if (error) throw new Error(error.message);
      after = row;
    } else if (body.action === "block" || body.action === "unblock") {
      const date = text(body.date, 10);
      if (!isValidDate(date)) return fail("Pick a valid date.");
      const { error } =
        body.action === "block"
          ? await admin.from("booking_blocked_dates").upsert({ blocked_date: date, note: text(body.note, 200) || null }, { onConflict: "blocked_date" })
          : await admin.from("booking_blocked_dates").delete().eq("blocked_date", date);
      if (error) throw new Error(error.message);
      after = { date };
    } else {
      return fail("Unknown action.");
    }
    await writeAuditLog({ actor: profile, action: `studio.calendar.${body.action}`, targetType: "booking_calendar", targetId: "main", after, request });
    return ok(await payload(admin));
  });
}
