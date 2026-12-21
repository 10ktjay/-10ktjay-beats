import { requireAdminSession } from "@/lib/auth/require-admin";
import { mapPackageRow } from "@/lib/site-cms";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const auth = await requireAdminSession("pricing_edit");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const id = String(body?.id ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-");
  const name = String(body?.name ?? "").trim();
  if (!id || id.length < 2) return Response.json({ ok: false, error: "Package id required." }, { status: 400 });
  if (name.length < 2) return Response.json({ ok: false, error: "Package name required." }, { status: 400 });

  const { count } = await admin.from("service_packages").select("id", { count: "exact", head: true });
  const row = {
    id,
    category: body?.category === "video" || body?.category === "bundle" ? body.category : "mix",
    name,
    summary: String(body?.summary ?? ""),
    includes: Array.isArray(body?.includes) ? body.includes.map(String) : [],
    price: Number(body?.price ?? 0),
    days: Number(body?.days ?? 1),
    days_max: body?.daysMax == null || body?.daysMax === "" ? null : Number(body.daysMax),
    rush: Number(body?.rush ?? 0),
    is_popular: Boolean(body?.is_popular),
    is_active: body?.is_active !== false,
    sort_order: Number(body?.sort_order ?? count ?? 0),
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await admin.from("service_packages").upsert(row, { onConflict: "id" }).select("*").single();
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, package: mapPackageRow(data as Record<string, unknown>) });
}
