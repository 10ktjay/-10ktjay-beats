import { requireAnyPermission } from "@/lib/auth/require-admin";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";

function adminDb() {
  return createServiceRoleClient() ?? createAdminClient();
}

export async function GET() {
  const auth = await requireAnyPermission(["promos_orders", "homepage"]);
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = adminDb();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { data, error } = await admin
    .from("donations")
    .select(
      "id,amount_cents,donor_name,message,shoutout_public,shoutout_hidden,status,email,source,stripe_session_id,created_at",
    )
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  const rows = data ?? [];
  const paid = rows.filter((row) => row.status === "paid");
  const totalCents = paid.reduce((sum, row) => sum + Number(row.amount_cents || 0), 0);
  const shoutoutCount = paid.filter((row) => row.shoutout_public && !row.shoutout_hidden).length;

  return Response.json({
    ok: true,
    totals: {
      count: paid.length,
      totalCents,
      shoutoutCount,
      pendingCount: rows.filter((row) => row.status === "pending").length,
    },
    donations: rows,
  });
}

export async function PATCH(request: Request) {
  const auth = await requireAnyPermission(["promos_orders", "homepage"]);
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = adminDb();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    shoutout_hidden?: boolean;
  } | null;

  const id = typeof body?.id === "string" ? body.id.trim() : "";
  if (!id) return Response.json({ ok: false, error: "Missing donation id." }, { status: 400 });
  if (typeof body?.shoutout_hidden !== "boolean") {
    return Response.json({ ok: false, error: "shoutout_hidden boolean required." }, { status: 400 });
  }

  const { data, error } = await admin
    .from("donations")
    .update({
      shoutout_hidden: body.shoutout_hidden,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select(
      "id,amount_cents,donor_name,message,shoutout_public,shoutout_hidden,status,email,source,stripe_session_id,created_at",
    )
    .single();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, donation: data });
}
