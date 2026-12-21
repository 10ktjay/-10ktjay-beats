import { requireAdminSession } from "@/lib/auth/require-admin";
import { purgeR2Keys, requireServiceAdmin, swapSortOrder } from "@/lib/admin-upload-mutate";
import { revalidateStorefront } from "@/lib/revalidate-storefront";

type Ctx = { params: Promise<{ id: string }> };

const SELECT = "id,title,raw_url,master_url,is_active,sort_order,created_at,raw_r2_key,master_r2_key";

/**
 * PATCH: { title?, is_active?, sort_order?, move?: "up"|"down" }
 * Setting is_active=true deactivates other demos.
 */
export async function PATCH(request: Request, context: Ctx) {
  const auth = await requireAdminSession("media_previews");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  if (!id) return Response.json({ ok: false, error: "Missing id." }, { status: 400 });

  const gate = requireServiceAdmin();
  if (gate.error) return gate.error;
  const admin = gate.admin!;

  const body = (await request.json().catch(() => null)) as {
    title?: string;
    is_active?: boolean;
    sort_order?: number;
    move?: "up" | "down";
  } | null;

  if (!body) return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });

  if (body.move === "up" || body.move === "down") {
    const result = await swapSortOrder(admin, "ab_demos", id, body.move);
    if (!result.ok) return Response.json({ ok: false, error: result.error }, { status: 500 });
    const { data, error } = await admin.from("ab_demos").select(SELECT).eq("id", id).single();
    if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    revalidateStorefront();
    return Response.json({ ok: true, demo: data, moved: result.moved });
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.title === "string" && body.title.trim().length >= 1) patch.title = body.title.trim();
  if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
  if (typeof body.sort_order === "number" && Number.isFinite(body.sort_order)) {
    patch.sort_order = Math.trunc(body.sort_order);
  }

  if (Object.keys(patch).length === 0) {
    return Response.json({ ok: false, error: "No valid fields to update." }, { status: 400 });
  }

  if (patch.is_active === true) {
    await admin.from("ab_demos").update({ is_active: false }).eq("is_active", true).neq("id", id);
  }

  const { data, error } = await admin.from("ab_demos").update(patch).eq("id", id).select(SELECT).single();
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  revalidateStorefront();
  return Response.json({ ok: true, demo: data });
}

export async function DELETE(_request: Request, context: Ctx) {
  const auth = await requireAdminSession("media_previews");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  if (!id) return Response.json({ ok: false, error: "Missing id." }, { status: 400 });

  const gate = requireServiceAdmin();
  if (gate.error) return gate.error;
  const admin = gate.admin!;

  const { data: row, error: loadError } = await admin
    .from("ab_demos")
    .select("id,raw_url,master_url,raw_r2_key,master_r2_key")
    .eq("id", id)
    .maybeSingle();

  if (loadError) return Response.json({ ok: false, error: loadError.message }, { status: 500 });
  if (!row) return Response.json({ ok: false, error: "Demo not found." }, { status: 404 });

  const deletedKeys = await purgeR2Keys(row.raw_r2_key, row.master_r2_key, row.raw_url, row.master_url);

  const { error } = await admin.from("ab_demos").delete().eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  revalidateStorefront();
  return Response.json({ ok: true, deletedKeys });
}
