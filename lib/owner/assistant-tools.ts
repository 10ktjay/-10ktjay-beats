import { createServiceRoleClient } from "@/lib/supabase/admin";

function db() {
  return createServiceRoleClient();
}

function sinceIso(days: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString();
}

export async function toolOrdersSummary(days = 1) {
  const admin = db();
  if (!admin) return { error: "Database unavailable." };
  const { data, error } = await admin
    .from("orders")
    .select("id,order_number,total_amount,status,created_at,items")
    .gte("created_at", sinceIso(days))
    .order("created_at", { ascending: false })
    .limit(25);
  if (error) return { error: error.message };
  const rows = data ?? [];
  const total = rows.reduce((sum, row) => sum + (Number(row.total_amount) || 0), 0);
  return {
    windowDays: days,
    count: rows.length,
    total,
    orders: rows.map((row) => ({
      id: row.id,
      number: row.order_number,
      total: row.total_amount,
      status: row.status,
      createdAt: row.created_at,
      itemCount: Array.isArray(row.items) ? row.items.length : 0,
    })),
  };
}

export async function toolBookingsSummary(days = 7) {
  const admin = db();
  if (!admin) return { error: "Database unavailable." };
  const { data, error } = await admin
    .from("bookings")
    .select("id,project_title,package_name,status,quoted_price_cents,due_today_cents,created_at")
    .gte("created_at", sinceIso(days))
    .order("created_at", { ascending: false })
    .limit(25);
  if (error) return { error: error.message };
  return { windowDays: days, count: data?.length ?? 0, bookings: data ?? [] };
}

export async function toolDonationsSummary(days = 1) {
  const admin = db();
  if (!admin) return { error: "Database unavailable." };
  const { data, error } = await admin
    .from("donations")
    .select("id,amount_cents,donor_name,status,shoutout_public,created_at")
    .gte("created_at", sinceIso(days))
    .order("created_at", { ascending: false })
    .limit(25);
  if (error) return { error: error.message };
  const rows = data ?? [];
  const paid = rows.filter((row) => row.status === "paid");
  return {
    windowDays: days,
    count: paid.length,
    totalCents: paid.reduce((sum, row) => sum + (Number(row.amount_cents) || 0), 0),
    tips: paid.map((row) => ({
      id: row.id,
      amountCents: row.amount_cents,
      name: row.donor_name,
      shoutout: row.shoutout_public,
      createdAt: row.created_at,
    })),
  };
}

export async function toolPromoSummary() {
  const admin = db();
  if (!admin) return { error: "Database unavailable." };
  const { data, error } = await admin
    .from("promo_codes")
    .select("id,code,label,discount_type,percent_off,custom_price,expires_at,max_uses,uses_count,is_active")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) return { error: error.message };
  return { count: data?.length ?? 0, promos: data ?? [] };
}

export async function toolPendingReactions() {
  const admin = db();
  if (!admin) return { error: "Database unavailable." };
  const { data, error } = await admin
    .from("reactions")
    .select("id,artist_name,track_title,status,location,created_at")
    .neq("status", "completed")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) return { error: error.message };
  return { count: data?.length ?? 0, submissions: data ?? [] };
}

export async function toolBeatsSummary() {
  const admin = db();
  if (!admin) return { error: "Database unavailable." };
  const { data, error } = await admin
    .from("uploads")
    .select("id,kind,title,status,metadata,created_at")
    .in("kind", ["beat", "pack", "vault"])
    .order("created_at", { ascending: false })
    .limit(15);
  if (error) return { error: error.message };
  return {
    count: data?.length ?? 0,
    items: (data ?? []).map((row) => {
      const meta = row.metadata && typeof row.metadata === "object" ? (row.metadata as Record<string, unknown>) : {};
      return {
        id: row.id,
        kind: row.kind,
        title: row.title,
        status: row.status,
        createdAt: row.created_at,
        genre: typeof meta.genre === "string" ? meta.genre : null,
        bpm: typeof meta.bpm === "number" ? meta.bpm : null,
        priceBasic: typeof meta.price_basic === "number" ? meta.price_basic : null,
      };
    }),
  };
}

export const READ_TOOLS = {
  orders_summary: toolOrdersSummary,
  bookings_summary: toolBookingsSummary,
  donations_summary: toolDonationsSummary,
  promo_summary: toolPromoSummary,
  pending_reactions: toolPendingReactions,
  beats_summary: toolBeatsSummary,
} as const;

export type ReadToolName = keyof typeof READ_TOOLS;
