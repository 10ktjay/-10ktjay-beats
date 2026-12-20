import { requireAdminSession } from "@/lib/auth/require-admin";
import { createAdminClient, createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { money } from "@/lib/format";

/** KPI strip for Admin Control Center Overview. */
export async function GET() {
  const auth = await requireAdminSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = (hasServiceRoleKey() ? createServiceRoleClient() : null) ?? createAdminClient();
  if (!admin) {
    return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });
  }

  const since = new Date();
  since.setDate(since.getDate() - 30);
  const sinceIso = since.toISOString();

  let pendingReactions = await admin
    .from("reactions")
    .select("id", { count: "exact", head: true })
    .neq("status", "completed")
    .or("is_hidden.is.null,is_hidden.eq.false");
  if (pendingReactions.error && /is_hidden/i.test(pendingReactions.error.message)) {
    pendingReactions = await admin
      .from("reactions")
      .select("id", { count: "exact", head: true })
      .neq("status", "completed");
  }

  const [pendingQa, pendingStories, openBookings, recentOrders, usersCount] = await Promise.all([
    admin
      .from("qa_questions")
      .select("id", { count: "exact", head: true })
      .in("status", ["pending", "queued"]),
    admin
      .from("anonymous_stories")
      .select("id", { count: "exact", head: true })
      .in("status", ["pending", "queued"]),
    admin
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .not("status", "ilike", "%deliver%")
      .not("status", "ilike", "%complete%"),
    admin
      .from("orders")
      .select("total_amount,created_at,status")
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: false })
      .limit(200),
    admin.from("profiles").select("id", { count: "exact", head: true }),
  ]);

  const pendingModeration =
    (pendingReactions.count ?? 0) + (pendingQa.count ?? 0) + (pendingStories.count ?? 0);

  let revenueCents = 0;
  for (const row of recentOrders.data ?? []) {
    const amount = Number(row.total_amount);
    if (Number.isFinite(amount)) revenueCents += Math.round(amount * 100);
  }

  return Response.json({
    ok: true,
    kpis: {
      pendingModeration,
      openBookings: openBookings.count ?? 0,
      recentRevenue: money(revenueCents / 100),
      recentRevenueRaw: revenueCents / 100,
      totalUsers: usersCount.count ?? 0,
      windowDays: 30,
    },
    warnings: [
      pendingReactions.error?.message,
      pendingQa.error?.message,
      pendingStories.error?.message,
      openBookings.error?.message,
      recentOrders.error?.message,
      usersCount.error?.message,
    ].filter(Boolean),
  });
}
