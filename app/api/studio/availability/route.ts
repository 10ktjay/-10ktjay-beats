import { connection } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { STUDIO_TZ } from "@/lib/studio/calendar";
import { loadAvailability } from "@/lib/studio/server-calendar";
import { ok } from "@/lib/studio/server-config";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  await connection();
  const limited = enforceRateLimit(request, "studio-availability", 120, 10 * 60 * 1000);
  if (limited) return limited;
  const result = await loadAvailability(createServiceRoleClient());
  if (!result.available) return ok({ available: false, reason: result.reason, timezone: STUDIO_TZ, days: [] });
  return ok({ available: true, timezone: result.settings.timezone, slotMinutes: result.settings.slotMinutes, days: result.days });
}
