import { requireAdminSession } from "@/lib/auth/require-admin";
import { purgeR2Keys, requireServiceAdmin, swapSortOrder } from "@/lib/admin-upload-mutate";
import { revalidateStorefront } from "@/lib/revalidate-storefront";
import {
  defaultAspectForCategory,
  isVideoAspect,
  isVideoPreviewCategory,
} from "@/lib/video-previews";

type Ctx = { params: Promise<{ id: string }> };

const SELECT =
  "id,title,category,aspect_ratio,video_url,thumbnail_url,is_featured,sort_order,created_at,r2_key,case_format,case_deliverables,case_turnaround,case_result,og_title,og_description,og_image_url";

/**
 * PATCH: { title?, category?, aspect?, aspect_ratio?, is_featured?, sort_order?, case_*, og_*, move?: "up"|"down" }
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
  } | null;

  if (!body) return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });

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

export async function DELETE(_request: Request, context: Ctx) {
  const auth = await requireAdminSession("media_previews");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  if (!id) return Response.json({ ok: false, error: "Missing id." }, { status: 400 });

  const gate = requireServiceAdmin();
  if (gate.error) return gate.error;
  const admin = gate.admin!;

  const { data: row, error: loadError } = await admin
    .from("video_previews")
    .select("id,r2_key,video_url,thumbnail_url")
    .eq("id", id)
    .maybeSingle();

  if (loadError) return Response.json({ ok: false, error: loadError.message }, { status: 500 });
  if (!row) return Response.json({ ok: false, error: "Preview not found." }, { status: 404 });

  const deletedKeys = await purgeR2Keys(row.r2_key, row.video_url, row.thumbnail_url);

  const { error } = await admin.from("video_previews").delete().eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  revalidateStorefront();
  return Response.json({ ok: true, deletedKeys });
}
