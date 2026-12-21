import { requireAdminSession } from "@/lib/auth/require-admin";
import { purgeR2Keys, requireServiceAdmin, swapSortOrder } from "@/lib/admin-upload-mutate";
import { writeAuditLog } from "@/lib/audit-log";
import { revalidateStorefront } from "@/lib/revalidate-storefront";
import {
  defaultAspectForCategory,
  isVideoAspect,
  isVideoPreviewCategory,
} from "@/lib/video-previews";
import { hidePatch, restorePatch, softDeleteRowPatch } from "@/lib/visibility";

type Ctx = { params: Promise<{ id: string }> };

const SELECT =
  "id,title,category,aspect_ratio,video_url,thumbnail_url,is_featured,sort_order,created_at,r2_key,case_format,case_deliverables,case_turnaround,case_result,og_title,og_description,og_image_url,is_hidden,hidden_at,deleted_at";
const SELECT_CORE =
  "id,title,category,aspect_ratio,video_url,thumbnail_url,is_featured,sort_order,created_at,r2_key,case_format,case_deliverables,case_turnaround,case_result,og_title,og_description,og_image_url";

/**
 * PATCH: { title?, category?, aspect?, aspect_ratio?, is_featured?, sort_order?, case_*, og_*, move?: "up"|"down", visibility?: "hide"|"show" }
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
    category?: string;
    aspect?: string;
    aspect_ratio?: string;
    is_featured?: boolean;
    sort_order?: number;
    case_format?: string | null;
    case_deliverables?: string | null;
    case_turnaround?: string | null;
    case_result?: string | null;
    og_title?: string | null;
    og_description?: string | null;
    og_image_url?: string | null;
    move?: "up" | "down";
    visibility?: "hide" | "show";
  } | null;

  if (!body) return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });

  if (body.visibility === "hide" || body.visibility === "show") {
    const hiding = body.visibility === "hide";
    const { data, error } = await admin
      .from("video_previews")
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
      targetType: "video_previews",
      targetId: id,
      after: { is_hidden: data.is_hidden, hidden_at: data.hidden_at },
      request,
    });
    revalidateStorefront();
    return Response.json({ ok: true, preview: data, visibility: hiding ? "hidden" : "visible" });
  }

  if (body.move === "up" || body.move === "down") {
    const result = await swapSortOrder(admin, "video_previews", id, body.move);
    if (!result.ok) return Response.json({ ok: false, error: result.error }, { status: 500 });
    const { data, error } = await admin.from("video_previews").select(SELECT).eq("id", id).single();
    if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    revalidateStorefront();
    return Response.json({ ok: true, preview: data, moved: result.moved });
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.title === "string" && body.title.trim().length >= 2) patch.title = body.title.trim();
  if (typeof body.is_featured === "boolean") patch.is_featured = body.is_featured;
  if (typeof body.sort_order === "number" && Number.isFinite(body.sort_order)) {
    patch.sort_order = Math.trunc(body.sort_order);
  }

  const categoryRaw = typeof body.category === "string" ? body.category.trim() : "";
  if (categoryRaw) {
    if (!isVideoPreviewCategory(categoryRaw)) {
      return Response.json({ ok: false, error: "Invalid category." }, { status: 400 });
    }
    patch.category = categoryRaw;
  }

  const aspectRaw = String(body.aspect ?? body.aspect_ratio ?? "").trim();
  if (aspectRaw) {
    if (!isVideoAspect(aspectRaw)) {
      return Response.json({ ok: false, error: "Invalid aspect ratio." }, { status: 400 });
    }
    patch.aspect_ratio = aspectRaw;
  } else if (categoryRaw && isVideoPreviewCategory(categoryRaw)) {
    patch.aspect_ratio = defaultAspectForCategory(categoryRaw);
  }

  const optionalText = (value: unknown) => {
    if (value === null) return null;
    if (typeof value !== "string") return undefined;
    return value.trim() || null;
  };
  for (const key of [
    "case_format",
    "case_deliverables",
    "case_turnaround",
    "case_result",
    "og_title",
    "og_description",
    "og_image_url",
  ] as const) {
    if (key in body) {
      const next = optionalText(body[key]);
      if (next !== undefined) patch[key] = next;
    }
  }

  if (Object.keys(patch).length === 0) {
    return Response.json({ ok: false, error: "No valid fields to update." }, { status: 400 });
  }

  const { data, error } = await admin.from("video_previews").update(patch).eq("id", id).select(SELECT).single();
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  revalidateStorefront();
  return Response.json({ ok: true, preview: data });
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
    const full = await admin.from("video_previews").select(SELECT).eq("id", id).maybeSingle();
    if (!full.error) {
      row = full.data as Record<string, unknown> | null;
    } else {
      const core = await admin.from("video_previews").select(SELECT_CORE).eq("id", id).maybeSingle();
      if (core.error) return Response.json({ ok: false, error: core.error.message }, { status: 500 });
      row = core.data as Record<string, unknown> | null;
    }
  }
  if (!row) return Response.json({ ok: false, error: "Preview not found." }, { status: 404 });

  const deletedKeys = await purgeR2Keys(
    typeof row.r2_key === "string" ? row.r2_key : null,
    typeof row.video_url === "string" ? row.video_url : null,
    typeof row.thumbnail_url === "string" ? row.thumbnail_url : null,
  );

  const { data, error } = await admin
    .from("video_previews")
    .update({
      ...softDeleteRowPatch(),
      is_featured: false,
      r2_key: null,
      video_url: "deleted",
      thumbnail_url: null,
    })
    .eq("id", id)
    .select(SELECT)
    .single();

  if (error) {
    // Fall back to hard delete when visibility columns are missing.
    const hard = await admin.from("video_previews").delete().eq("id", id);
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
    targetType: "video_previews",
    targetId: id,
    before: { title: row.title, r2_key: row.r2_key },
    after: { deletedKeys, deleted_at: data?.deleted_at ?? null },
    request,
  });

  revalidateStorefront();
  return Response.json({ ok: true, deletedKeys, preview: data ?? null });
}
