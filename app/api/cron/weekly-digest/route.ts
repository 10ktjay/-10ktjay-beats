import { connection } from "next/server";
import { digestWindowDays, sendOwnerAlert } from "@/lib/owner-alerts";
import { createServiceRoleClient } from "@/lib/supabase/admin";

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

/**
 * Monday 14:00 UTC digest.
 * Set OWNER_DIGEST_CADENCE=daily and change the vercel.json schedule to `0 14 * * *`
 * when a daily email is wanted. The default window is 7 days.
 */
export async function GET(request: Request) {
  await connection();
  if (!authorized(request)) {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const days = digestWindowDays();
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - days);
  const sinceIso = since.toISOString();
  const admin = createServiceRoleClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const [orders, tips, bookings, reactions] = await Promise.all([
    admin.from("orders").select("id,total_amount").gte("created_at", sinceIso),
    admin.from("donations").select("amount_cents").eq("status", "paid").gte("created_at", sinceIso),
    admin.from("bookings").select("id").gte("created_at", sinceIso),
    admin.from("reactions").select("id").neq("status", "completed"),
  ]);

  const orderRows = orders.data ?? [];
  const revenue = orderRows.reduce((sum, row) => sum + (Number(row.total_amount) || 0), 0);
  const tipCents = (tips.data ?? []).reduce((sum, row) => sum + (Number(row.amount_cents) || 0), 0);
  const cadence = days === 1 ? "daily" : "weekly";
  const text = [
    `${cadence === "daily" ? "Daily" : "Weekly"} studio digest`,
    "",
    `Window: last ${days} day(s)`,
    `Orders: ${orderRows.length}`,
    `Order total: $${revenue.toFixed(2)}`,
    `Tips: $${(tipCents / 100).toFixed(2)}`,
    `Bookings: ${bookings.data?.length ?? 0}`,
    `Pending reactions: ${reactions.data?.length ?? 0}`,
  ].join("\n");

  await sendOwnerAlert({
    kind: "digest",
    subject: cadence === "daily" ? "Daily studio digest" : "Weekly studio digest",
    text,
  });
  return Response.json({ ok: true, cadence, days });
}
