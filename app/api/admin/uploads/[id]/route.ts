import { requireAdminSession } from "@/lib/auth/require-admin";
import { purgeR2Keys, requireServiceAdmin, swapSortOrder } from "@/lib/admin-upload-mutate";
import { writeAuditLog } from "@/lib/audit-log";
import { applyPrimaryAsPreviewMetadata, resolveBeatPreviewSource } from "@/lib/beat-preview";
import { applyPreviewClipValidation, previewClipChanged } from "@/lib/preview-clip-validate";
import { revalidateStorefront } from "@/lib/revalidate-storefront";
import { syncBeatFromUpload } from "@/lib/sync-beat-from-upload";

type Ctx = { params: Promise<{ id: string }> };
const KINDS = ["beat", "pack", "vault", "photo"] as const;

/**
 * PATCH body:
 * { title?, status?, kind?, metadata?, sort_order?, move?: "up"|"down" }
 */
export async function PATCH(request: Request, context: Ctx) {
  const auth = await requireAdminSession("beats_edit");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  if (!id) return Response.json({ ok: false, error: "Missing id." }, { status: 400 });

  const gate = requireServiceAdmin();
  if (gate.error) return gate.error;
  const admin = gate.admin!;

  const body = (await request.json().catch(() => null)) as {
    title?: string;
    status?: string;
    kind?: string;
    metadata?: Record<string, unknown>;
    sort_order?: number;
    move?: "up" | "down";
  } | null;

  if (!body) return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });

  if (body.move === "up" || body.move === "down") {
    const result = await swapSortOrder(admin, "uploads", id, body.move);
    if (!result.ok) return Response.json({ ok: false, error: result.error }, { status: 500 });
    const { data, error } = await admin
      .from("uploads")
      .select("id,kind,title,metadata,r2_key,cover_url,preview_url,status,sort_order,created_at")
      .eq("id", id)
      .single();
    if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    revalidateStorefront();
    return Response.json({ ok: true, upload: data, moved: result.moved });
  }

  const { data: existing, error: existingError } = await admin
    .from("uploads")
    .select("id,kind,title,metadata,r2_key,cover_url,preview_url,status,sort_order,created_at")
    .eq("id", id)
    .maybeSingle();
  if (existingError) return Response.json({ ok: false, error: existingError.message }, { status: 500 });
  if (!existing) return Response.json({ ok: false, error: "Upload not found." }, { status: 404 });

  const patch: Record<string, unknown> = {};
  if (typeof body.title === "string" && body.title.trim().length >= 2) patch.title = body.title.trim();
  if (body.status === "draft" || body.status === "published") patch.status = body.status;
  if (typeof body.kind === "string" && (KINDS as readonly string[]).includes(body.kind)) patch.kind = body.kind;
  const beforeMeta =
    existing.metadata && typeof existing.metadata === "object"
      ? (existing.metadata as Record<string, unknown>)
      : {};
  let afterMeta: Record<string, unknown> | null = null;
  if (body.metadata && typeof body.metadata === "object") {
    const meta = { ...body.metadata };
    delete meta.file_r2_key;
    delete meta.file_url;
    delete meta.fileUrl;
    delete meta.master_url;
    delete meta.download_url;
    const kindForClip = String(patch.kind ?? existing.kind ?? "");
    const validated = applyPreviewClipValidation(meta, kindForClip);
    patch.metadata = validated.metadata;
    afterMeta = validated.metadata;
  }
  if (typeof body.sort_order === "number" && Number.isFinite(body.sort_order)) {
    patch.sort_order = Math.trunc(body.sort_order);
  }

  // Heal published beat rows that only have a streamable primary (no separate preview).
  const kindForHeal = String(patch.kind ?? existing.kind ?? "");
  const statusForHeal = String(patch.status ?? existing.status ?? "");
  if (kindForHeal === "beat" && statusForHeal === "published") {
    const metaForHeal =
      (patch.metadata as Record<string, unknown> | undefined) ??
      (existing.metadata && typeof existing.metadata === "object"
        ? ({ ...(existing.metadata as Record<string, unknown>) } as Record<string, unknown>)
        : {});
    const healed = applyPrimaryAsPreviewMetadata({
      kind: "beat",
      fileKey: typeof existing.r2_key === "string" ? existing.r2_key : null,
      previewKey: typeof metaForHeal.preview_r2_key === "string" ? metaForHeal.preview_r2_key : null,
      previewUrl: typeof existing.preview_url === "string" ? existing.preview_url : null,
      metadata: metaForHeal,
    });
    const preview = resolveBeatPreviewSource({
      preview_url: healed.previewUrl ?? existing.preview_url,
      r2_key: typeof existing.r2_key === "string" ? existing.r2_key : null,
      metadata: healed.metadata,
    });
    if (preview.previewKey || preview.previewUrl) {
      patch.metadata = healed.metadata;
      afterMeta = healed.metadata;
      if (preview.previewUrl && preview.previewUrl !== existing.preview_url) {
        patch.preview_url = preview.previewUrl;
      }
    }
  }

  if (Object.keys(patch).length === 0) {
    return Response.json({ ok: false, error: "No valid fields to update." }, { status: 400 });
  }

  const { data, error } = await admin
    .from("uploads")
    .update(patch)
    .eq("id", id)
    .select("id,kind,title,metadata,r2_key,cover_url,preview_url,status,sort_order,created_at")
    .single();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  let warning: string | undefined;
  const kind = String(data.kind || "");
  if (kind === "beat") {
    const synced = await syncBeatFromUpload(admin, {
      title: String(data.title || ""),
      status: String(data.status || "draft"),
      cover_url: data.cover_url,
      preview_url: data.preview_url,
      r2_key: typeof data.r2_key === "string" ? data.r2_key : null,
      metadata: (data.metadata && typeof data.metadata === "object"
        ? data.metadata
        : {}) as Record<string, unknown>,
    });
    if (!synced.ok) warning = `Upload saved, but beats sync failed: ${synced.error}`;
  }

  if (afterMeta && previewClipChanged(beforeMeta, afterMeta)) {
    await writeAuditLog({
      actor: { id: auth.profile.id, email: auth.profile.email, role: auth.profile.role },
      action: "preview_window.update",
      targetType: "uploads",
      targetId: id,
      before: {
        preview_mode: beforeMeta.preview_mode ?? "first45",
        preview_start_sec: beforeMeta.preview_start_sec ?? 0,
        duration_sec: beforeMeta.duration_sec ?? null,
      },
      after: {
        preview_mode: afterMeta.preview_mode,
        preview_start_sec: afterMeta.preview_start_sec,
        duration_sec: afterMeta.duration_sec ?? null,
      },
      request,
    });
  }

  revalidateStorefront();
  return Response.json({ ok: true, upload: data, warning });
}

export async function DELETE(_request: Request, context: Ctx) {
  const auth = await requireAdminSession("beats_edit");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  if (!id) return Response.json({ ok: false, error: "Missing id." }, { status: 400 });

  const gate = requireServiceAdmin();
  if (gate.error) return gate.error;
  const admin = gate.admin!;

  const { data: row, error: loadError } = await admin
    .from("uploads")
    .select("id,r2_key,cover_url,preview_url,metadata")
    .eq("id", id)
    .maybeSingle();

  if (loadError) return Response.json({ ok: false, error: loadError.message }, { status: 500 });
  if (!row) return Response.json({ ok: false, error: "Upload not found." }, { status: 404 });

  const meta = (row.metadata && typeof row.metadata === "object" ? row.metadata : {}) as Record<string, unknown>;
  const deletedKeys = await purgeR2Keys(
    row.r2_key,
    row.cover_url,
    row.preview_url,
    typeof meta.file_r2_key === "string" ? meta.file_r2_key : null,
    typeof meta.preview_r2_key === "string" ? meta.preview_r2_key : null,
    typeof meta.cover_r2_key === "string" ? meta.cover_r2_key : null,
  );

  const { error } = await admin.from("uploads").delete().eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  revalidateStorefront();
  return Response.json({ ok: true, deletedKeys });
}
