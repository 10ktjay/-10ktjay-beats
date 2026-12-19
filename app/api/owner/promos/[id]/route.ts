import { requireMasterOwnerSession } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ ok: false, error: "Invalid JSON." }, { status: 400 });

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.label === "string") patch.label = body.label;
  if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
  if ("percent_off" in body) {
    patch.percent_off = body.percent_off == null || body.percent_off === "" ? null : Number(body.percent_off);
  }
  if ("amount_off" in body) {
    patch.amount_off = body.amount_off == null || body.amount_off === "" ? null : Number(body.amount_off);
  }

  const { data, error } = await admin.from("promo_codes").update(patch).eq("id", id).select("*").single();
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({
    ok: true,
    promo: {
      id: String(data.id),
      code: String(data.code),
      label: String(data.label ?? ""),
      percent_off: data.percent_off == null ? null : Number(data.percent_off),
      amount_off: data.amount_off == null ? null : Number(data.amount_off),
      is_active: data.is_active !== false,
    },
  });
}

export async function DELETE(_request: Request, context: Ctx) {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { error } = await admin.from("promo_codes").delete().eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
