import { requireAdminSession } from "@/lib/auth/require-admin";
import { hasPermission, isMasterOwner } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { money } from "@/lib/format";

export async function GET() {
  const auth = await requireAdminSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const access = { email: auth.profile.email, permissions: auth.profile.permissions };
  const allowed =
    isMasterOwner(access.email) ||
    hasPermission(access, "manage_users") ||
    hasPermission(access, "manage_uploads");
  if (!allowed) {
    return Response.json({ ok: false, error: "Missing orders permission." }, { status: 403 });
  }

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { data, error } = await admin
    .from("orders")
    .select("id,order_number,items,total_amount,status,created_at,user_id")
    .order("created_at", { ascending: false })
    .limit(80);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  const userIds = [...new Set((data ?? []).map((row) => row.user_id).filter(Boolean))] as string[];
  const emailByUser = new Map<string, string>();
  if (userIds.length) {
    const { data: profiles } = await admin.from("profiles").select("id,email,display_name").in("id", userIds);
    for (const profile of profiles ?? []) {
      emailByUser.set(profile.id, (profile.email as string) || "");
    }
  }

  const orders = (data ?? []).map((row) => {
    const items = Array.isArray(row.items)
      ? row.items.map((item) => (typeof item === "string" ? item : JSON.stringify(item)))
      : [];
    return {
      id: row.id as string,
      orderNumber: (row.order_number as string) || `#${String(row.id).slice(0, 8)}`,
      items,
      total: money(Number(row.total_amount) || 0),
      totalRaw: Number(row.total_amount) || 0,
      status: (row.status as string) || "paid",
      createdAt: row.created_at as string | null,
      userId: row.user_id as string | null,
      customerEmail: row.user_id ? emailByUser.get(row.user_id as string) || null : null,
    };
  });

  return Response.json({ ok: true, orders });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const access = { email: auth.profile.email, permissions: auth.profile.permissions };
  const allowed =
    isMasterOwner(access.email) ||
    hasPermission(access, "manage_users") ||
    hasPermission(access, "manage_uploads");
  if (!allowed) {
    return Response.json({ ok: false, error: "Missing orders permission." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as { id?: string; status?: string } | null;
  const id = body?.id?.trim();
  const status = body?.status?.trim();
  if (!id || !status) {
    return Response.json({ ok: false, error: "id and status required." }, { status: 400 });
  }

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { error } = await admin.from("orders").update({ status }).eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
