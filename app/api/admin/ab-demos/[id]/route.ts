import { requireAdminSession } from "@/lib/auth/require-admin";
import { purgeR2Keys, requireServiceAdmin, swapSortOrder } from "@/lib/admin-upload-mutate";
import { writeAuditLog } from "@/lib/audit-log";
import { revalidateStorefront } from "@/lib/revalidate-storefront";
import { hidePatch, restorePatch, softDeleteRowPatch } from "@/lib/visibility";

type Ctx = { params: Promise<{ id: string }> };

const SELECT =
  "id,title,raw_url,master_url,is_active,sort_order,created_at,raw_r2_key,master_r2_key,is_hidden,hidden_at,deleted_at";
const SELECT_CORE = "id,title,raw_url,master_url,is_active,sort_order,created_at,raw_r2_key,master_r2_key";

/**
 * PATCH: { title?, is_active?, sort_order?, move?: "up"|"down", visibility?: "hide"|"show" }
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
    visibility?: "hide" | "show";
  } | null;

  if (!body) return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });

  if (body.visibility === "hide" || body.visibility === "show") {
    const hiding = body.visibility === "hide";
    const { data, error } = await admin
      .from("ab_demos")
      .update(hiding ? hidePatch() : restorePatch())
      .eq("id", id)
      .select(SELECT)
      .single();
    if (error) {
      const hint = /is_hidden|hidden_at|deleted_at/i.test(error.message)
        ? " Run supabase/PASTE_MEDIA_VISIBILITY.sql in Supabase."
        : "";
      return Response.json({ ok: false, error: `${error.message}${hint}` }, { status: 500 });
    }
    await writeAuditLog({
      actor: { id: auth.profile.id, email: auth.profile.email, role: auth.profile.role },
      action: hiding ? "item_hidden" : "item_restored",
      targetType: "ab_demos",
      targetId: id,
      after: { is_hidden: data.is_hidden, hidden_at: data.hidden_at },
      request,
    });
    revalidateStorefront();
    return Response.json({ ok: true, demo: data, visibility: hiding ? "hidden" : "visible" });
  }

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

export async function DELETE(request: Request, context: Ctx) {
  const auth = await requireAdminSession("media_previews");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  if (!id) return Response.json({ ok: false, error: "Missing id." }, { status: 400 });

  const gate = requireServiceAdmin();
  if (gate.error) return gate.error;
  const admin = gate.admin!;

  let row: Record<string, unknown> | null = null;
  {
    const full = await admin.from("ab_demos").select(SELECT).eq("id", id).maybeSingle();
    if (!full.error) {
      row = full.data as Record<string, unknown> | null;
    } else {
      const core = await admin.from("ab_demos").select(SELECT_CORE).eq("id", id).maybeSingle();
      if (core.error) return Response.json({ ok: false, error: core.error.message }, { status: 500 });
      row = core.data as Record<string, unknown> | null;
    }
  }
  if (!row) return Response.json({ ok: false, error: "Demo not found." }, { status: 404 });

  const deletedKeys = await purgeR2Keys(
    typeof row.raw_r2_key === "string" ? row.raw_r2_key : null,
    typeof row.master_r2_key === "string" ? row.master_r2_key : null,
    typeof row.raw_url === "string" ? row.raw_url : null,
    typeof row.master_url === "string" ? row.master_url : null,
  );

  const { data, error } = await admin
    .from("ab_demos")
    .update({
      ...softDeleteRowPatch(),
      is_active: false,
      raw_url: "deleted",
      master_url: "deleted",
      raw_r2_key: null,
      master_r2_key: null,
    })
    .eq("id", id)
    .select(SELECT)
    .single();

  if (error) {
    const hard = await admin.from("ab_demos").delete().eq("id", id);
    if (hard.error) {
      const hint = /is_hidden|hidden_at|deleted_at/i.test(error.message)
        ? " Run supabase/PASTE_MEDIA_VISIBILITY.sql in Supabase."
        : "";
      return Response.json({ ok: false, error: `${error.message}${hint}` }, { status: 500 });
    }
  }

  await writeAuditLog({
    actor: { id: auth.profile.id, email: auth.profile.email, role: auth.profile.role },
    action: "item_deleted",
    targetType: "ab_demos",
    targetId: id,
    before: { title: row.title },
    after: { deletedKeys, deleted_at: data?.deleted_at ?? null },
    request,
  });

  revalidateStorefront();
  return Response.json({ ok: true, deletedKeys, demo: data ?? null });
}
