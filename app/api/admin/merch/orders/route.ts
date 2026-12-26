import { connection } from "next/server";
import { isAdminOrOwner } from "@/lib/auth/permissions";
import { requireAdminSession } from "@/lib/auth/require-admin";
import { MERCH_ORDER_SELECT, mapMerchOrderRow } from "@/lib/merch";
import { retryMerchOrderFulfillment } from "@/lib/merch/orders";
import { createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";

async function requireMerchAdmin() {
  const auth = await requireAdminSession();
  if (!auth.ok) return auth;
  if (!isAdminOrOwner({ role: auth.profile.role })) {
    return { ok: false as const, status: 403, error: "Admin or owner access required." };
  }
  return auth;
}

export async function GET() {
  await connection();
  const auth = await requireMerchAdmin();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  if (!hasServiceRoleKey()) {
    return Response.json(
      { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY missing — cannot read merch_orders." },
      { status: 503 },
    );
  }
  const admin = createServiceRoleClient();
  if (!admin) {
    return Response.json(
      { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY missing — cannot read merch_orders." },
      { status: 503 },
    );
  }

  const { data, error } = await admin
    .from("merch_orders")
    .select(MERCH_ORDER_SELECT)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    return Response.json(
      { ok: false, error: error.message, orders: [] },
      { status: error.message.toLowerCase().includes("merch_orders") ? 503 : 500 },
    );
  }
  return Response.json({
    ok: true,
    orders: (data ?? []).map((row) => mapMerchOrderRow(row as Record<string, unknown>)),
  });
}

export async function POST(request: Request) {
  await connection();
  const auth = await requireMerchAdmin();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const id = String(body?.id ?? "").trim();
  if (!id) return Response.json({ ok: false, error: "Order id is required." }, { status: 400 });

  try {
    const order = await retryMerchOrderFulfillment(id);
    return Response.json({ ok: true, order });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not send order to provider.";
    const status = /not found/i.test(message) ? 404 : /Self-Ship|Only pending/i.test(message) ? 400 : 500;
    return Response.json({ ok: false, error: message }, { status });
  }
}
