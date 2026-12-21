import { requireAdminSession } from "@/lib/auth/require-admin";
import { mapPackageRow } from "@/lib/site-cms";
import { createAdminClient } from "@/lib/supabase/admin";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  const auth = await requireAdminSession("pricing_edit");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ ok: false, error: "Invalid JSON." }, { status: 400 });

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.name === "string") patch.name = body.name.trim();
  if (typeof body.summary === "string") patch.summary = body.summary;
  if (typeof body.category === "string") patch.category = body.category;
  if (Array.isArray(body.includes)) patch.includes = body.includes.map(String);
  if (body.price != null) patch.price = Number(body.price);
  if (body.days != null) patch.days = Number(body.days);
  if ("daysMax" in body) patch.days_max = body.daysMax == null || body.daysMax === "" ? null : Number(body.daysMax);
  if (body.rush != null) patch.rush = Number(body.rush);
  if (typeof body.is_popular === "boolean") patch.is_popular = body.is_popular;
  if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
  if (body.sort_order != null) patch.sort_order = Number(body.sort_order);

  // sale_price_override: null/"" clears; 0 = Free; omit key = leave unchanged
  if ("sale_price_override" in body || "salePrice" in body) {
    const raw = "sale_price_override" in body ? body.sale_price_override : body.salePrice;
    if (raw === null || raw === undefined || raw === "") {
      patch.sale_price_override = null;
    } else {
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) {
        return Response.json(
          { ok: false, error: "Sale price override must be $0 or greater (or blank to clear)." },
          { status: 400 },
        );
      }
      patch.sale_price_override = Math.round(n * 100) / 100;
    }
  }

  const { data, error } = await admin.from("service_packages").update(patch).eq("id", id).select("*").single();
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, package: mapPackageRow(data as Record<string, unknown>) });
}

export async function DELETE(_request: Request, context: Ctx) {
  const auth = await requireAdminSession("pricing_edit");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { error } = await admin.from("service_packages").delete().eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
