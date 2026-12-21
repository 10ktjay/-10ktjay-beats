import { writeAuditLog } from "@/lib/audit-log";
import { requireAdminSession } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  const auth = await requireAdminSession("promos_orders");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as { status?: string } | null;
  const status = String(body?.status ?? "").trim();
  if (!status) return Response.json({ ok: false, error: "status required." }, { status: 400 });

  const { data, error } = await admin.from("orders").update({ status }).eq("id", id).select("id,status").single();
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  if (status === "refunded") {
    await writeAuditLog({
      actor: auth.profile,
      action: "order.refund",
      targetType: "orders",
      targetId: id,
      after: { status },
      request,
    });
  }
  return Response.json({ ok: true, order: data });
}
