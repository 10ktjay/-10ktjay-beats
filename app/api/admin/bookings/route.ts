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
    hasPermission(access, "manage_uploads") ||
    hasPermission(access, "manage_users");
  if (!allowed) {
    return Response.json({ ok: false, error: "Missing bookings permission." }, { status: 403 });
  }

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { data, error } = await admin
    .from("bookings")
    .select(
      "id,client_name,client_email,project_title,package_id,package_name,rush,status,created_at,reference_url,stems_url,mix_notes,editing_notes,payment_option,quoted_price_cents,due_today_cents",
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  const bookings = (data ?? []).map((row) => ({
    id: row.id,
    clientName: row.client_name,
    clientEmail: row.client_email,
    projectTitle: row.project_title,
    packageId: row.package_id,
    packageName: row.package_name,
    rush: Boolean(row.rush),
    status: row.status,
    createdAt: row.created_at,
    referenceUrl: row.reference_url,
    stemsUrl: row.stems_url,
    mixNotes: row.mix_notes,
    editingNotes: row.editing_notes,
    payment: row.payment_option,
    quotedPrice:
      row.quoted_price_cents != null ? money(Number(row.quoted_price_cents) / 100) : null,
    dueToday: row.due_today_cents != null ? money(Number(row.due_today_cents) / 100) : null,
  }));

  return Response.json({ ok: true, bookings });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const access = { email: auth.profile.email, permissions: auth.profile.permissions };
  const allowed =
    isMasterOwner(access.email) ||
    hasPermission(access, "manage_uploads") ||
    hasPermission(access, "manage_users");
  if (!allowed) {
    return Response.json({ ok: false, error: "Missing bookings permission." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    status?: string;
  } | null;

  const id = body?.id?.trim();
  const status = body?.status?.trim();
  if (!id || !status) {
    return Response.json({ ok: false, error: "id and status required." }, { status: 400 });
  }

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { error } = await admin.from("bookings").update({ status }).eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
