import { requireMasterOwnerSession } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const code = String(body?.code ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  if (code.length < 2) return Response.json({ ok: false, error: "Promo code required." }, { status: 400 });

  const { data, error } = await admin
    .from("promo_codes")
    .upsert(
      {
        code,
        label: String(body?.label ?? code),
        percent_off: body?.percent_off == null || body.percent_off === "" ? null : Number(body.percent_off),
        amount_off: body?.amount_off == null || body.amount_off === "" ? null : Number(body.amount_off),
        is_active: body?.is_active !== false,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "code" },
    )
    .select("*")
    .single();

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
