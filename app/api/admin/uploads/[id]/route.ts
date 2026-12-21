import { requireAdminSession } from "@/lib/auth/require-admin";
import { purgeR2Keys, requireServiceAdmin, swapSortOrder } from "@/lib/admin-upload-mutate";
import { writeAuditLog } from "@/lib/audit-log";
import { applyPrimaryAsPreviewMetadata, resolveBeatPreviewSource } from "@/lib/beat-preview";
import { applyPreviewClipValidation, previewClipChanged } from "@/lib/preview-clip-validate";
import { revalidateStorefront } from "@/lib/revalidate-storefront";
import { syncBeatFromUpload } from "@/lib/sync-beat-from-upload";
import { syncBeatVisibilityFromUpload } from "@/lib/sync-beat-visibility";
import { syncReleaseVisibilityFromUpload } from "@/lib/sync-release-visibility";
import { hidePatch, restorePatch, softDeleteUploadPatch } from "@/lib/visibility";

function releaseMetaFromUpload(row: {
  title?: string | null;
  metadata?: Record<string, unknown> | null;
}) {
  const meta =
    row.metadata && typeof row.metadata === "object" ? (row.metadata as Record<string, unknown>) : {};
  return {
    title: String(row.title || ""),
    releaseId: typeof meta.release_id === "string" ? meta.release_id : null,
    releaseType: typeof meta.release_type === "string" ? meta.release_type : null,
  };
}

type Ctx = { params: Promise<{ id: string }> };
const KINDS = ["beat", "pack", "vault", "photo"] as const;

const UPLOAD_SELECT =
  "id,kind,title,metadata,r2_key,cover_url,preview_url,status,sort_order,created_at,is_hidden,hidden_at,deleted_at";
const UPLOAD_SELECT_CORE =
  "id,kind,title,metadata,r2_key,cover_url,preview_url,status,sort_order,created_at";

type UploadRecord = {
  id: string;
  kind?: string | null;
  title?: string | null;
  metadata?: Record<string, unknown> | null;
  r2_key?: string | null;
  cover_url?: string | null;
  preview_url?: string | null;
  status?: string | null;
  sort_order?: number | null;
  created_at?: string | null;
  is_hidden?: boolean | null;
  hidden_at?: string | null;
  deleted_at?: string | null;
};

async function selectUpload(
  admin: NonNullable<ReturnType<typeof requireServiceAdmin>["admin"]>,
  id: string,
): Promise<{ data: UploadRecord | null; error: { message: string } | null }> {
  const full = await admin.from("uploads").select(UPLOAD_SELECT).eq("id", id).maybeSingle();
  if (!full.error) return { data: full.data as UploadRecord | null, error: null };
  const core = await admin.from("uploads").select(UPLOAD_SELECT_CORE).eq("id", id).maybeSingle();
  return { data: (core.data as UploadRecord | null) ?? null, error: core.error };
}

/**
 * PATCH body:
 * { title?, status?, kind?, metadata?, sort_order?, move?: "up"|"down", visibility?: "hide"|"show" }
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
    visibility?: "hide" | "show";
  } | null;

  if (!body) return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });

  if (body.move === "up" || body.move === "down") {
    const result = await swapSortOrder(admin, "uploads", id, body.move);
    if (!result.ok) return Response.json({ ok: false, error: result.error }, { status: 500 });
    const { data, error } = await selectUpload(admin, id);
    if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    revalidateStorefront();
    return Response.json({ ok: true, upload: data, moved: result.moved });
  }

  const { data: existing, error: existingError } = await selectUpload(admin, id);
  if (existingError) return Response.json({ ok: false, error: existingError.message }, { status: 500 });
  if (!existing) return Response.json({ ok: false, error: "Upload not found." }, { status: 404 });

  // OCC Hide / Restore — keep R2 + row; remove or restore on all public surfaces.
  if (body.visibility === "hide" || body.visibility === "show") {
    if (existing.deleted_at || existing.status === "deleted") {
      return Response.json(
        { ok: false, error: "Deleted items cannot be restored via Hide — they stay soft-deleted." },
        { status: 400 },
      );
    }
    const hiding = body.visibility === "hide";
    const visibilityPatch = hiding ? hidePatch() : restorePatch();
    const { data, error } = await admin
      .from("uploads")
      .update(visibilityPatch)
      .eq("id", id)
      .select(UPLOAD_SELECT)
      .single();
    if (error) {
      const hint = /is_hidden|hidden_at|deleted_at/i.test(error.message)
        ? " Run supabase/PASTE_MEDIA_VISIBILITY.sql in Supabase."
        : "";
      return Response.json({ ok: false, error: `${error.message}${hint}` }, { status: 500 });
    }

    const kind = String(data.kind || existing.kind || "");
    if (kind === "beat") {
      await syncBeatVisibilityFromUpload(admin, {
        title: String(data.title || existing.title || ""),
        action: hiding ? "hide" : "restore",
      });
    }
    if (kind === "vault") {
      const releaseMeta = releaseMetaFromUpload({
        title: data.title || existing.title,
        metadata:
          (data.metadata as Record<string, unknown> | null | undefined) ?? existing.metadata ?? null,
      });
      await syncReleaseVisibilityFromUpload(admin, {
        ...releaseMeta,
        action: hiding ? "hide" : "restore",
      });
    }

    await writeAuditLog({
      actor: { id: auth.profile.id, email: auth.profile.email, role: auth.profile.role },
      action: hiding ? "item_hidden" : "item_restored",
      targetType: "uploads",
      targetId: id,
      before: {
        is_hidden: existing.is_hidden ?? false,
        hidden_at: existing.hidden_at ?? null,
        status: existing.status,
      },
      after: {
        is_hidden: data.is_hidden ?? hiding,
        hidden_at: data.hidden_at ?? null,
        status: data.status,
      },
      request,
    });

    revalidateStorefront();
    return Response.json({
      ok: true,
      upload: data,
      visibility: hiding ? "hidden" : "visible",
    });
  }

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
    .select(UPLOAD_SELECT)
    .single();

  if (error) {
    // Retry without visibility columns when migration lags.
    const retry = await admin
      .from("uploads")
      .update(patch)
      .eq("id", id)
      .select(UPLOAD_SELECT_CORE)
      .single();
    if (retry.error) return Response.json({ ok: false, error: retry.error.message }, { status: 500 });
    const dataCore = retry.data;
    let warning: string | undefined;
    if (String(dataCore.kind || "") === "beat") {
      const synced = await syncBeatFromUpload(admin, {
        title: String(dataCore.title || ""),
        status: String(dataCore.status || "draft"),
        cover_url: dataCore.cover_url,
        preview_url: dataCore.preview_url,
        r2_key: typeof dataCore.r2_key === "string" ? dataCore.r2_key : null,
        metadata: (dataCore.metadata && typeof dataCore.metadata === "object"
          ? dataCore.metadata
          : {}) as Record<string, unknown>,
      });
      if (!synced.ok) warning = `Upload saved, but beats sync failed: ${synced.error}`;
    }
    revalidateStorefront();
    return Response.json({ ok: true, upload: dataCore, warning });
  }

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

/**
 * Soft-delete: set deleted_at + status=deleted, purge R2 objects, audit item_deleted.
 * Row is kept for audit; public queries exclude it.
 */
export async function DELETE(request: Request, context: Ctx) {
  const auth = await requireAdminSession("beats_edit");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  if (!id) return Response.json({ ok: false, error: "Missing id." }, { status: 400 });

  const gate = requireServiceAdmin();
  if (gate.error) return gate.error;
  const admin = gate.admin!;

  const { data: row, error: loadError } = await selectUpload(admin, id);

  if (loadError) return Response.json({ ok: false, error: loadError.message }, { status: 500 });
  if (!row) return Response.json({ ok: false, error: "Upload not found." }, { status: 404 });

  if (row.deleted_at || row.status === "deleted") {
    return Response.json({ ok: true, alreadyDeleted: true, deletedKeys: [] });
  }

  const meta = (row.metadata && typeof row.metadata === "object" ? row.metadata : {}) as Record<
    string,
    unknown
  >;
  const deletedKeys = await purgeR2Keys(
    row.r2_key,
    row.cover_url,
    row.preview_url,
    typeof meta.file_r2_key === "string" ? meta.file_r2_key : null,
    typeof meta.preview_r2_key === "string" ? meta.preview_r2_key : null,
    typeof meta.cover_r2_key === "string" ? meta.cover_r2_key : null,
    typeof meta.layers_preview_r2_key === "string" ? meta.layers_preview_r2_key : null,
    typeof meta.club_preview_r2_key === "string" ? meta.club_preview_r2_key : null,
    typeof meta.vocal_preview_r2_key === "string" ? meta.vocal_preview_r2_key : null,
  );

  const softPatch = {
    ...softDeleteUploadPatch(),
    // Clear public URLs after R2 revoke so stale signed/public links stop resolving from the row.
    r2_key: null,
    preview_url: null,
    cover_url: null,
    metadata: {
      ...meta,
      file_r2_key: null,
      preview_r2_key: null,
      cover_r2_key: null,
      layers_preview_r2_key: null,
      deleted_r2_keys: deletedKeys,
    },
  };

  const { data, error } = await admin
    .from("uploads")
    .update(softPatch)
    .eq("id", id)
    .select(UPLOAD_SELECT)
    .single();

  if (error) {
    const hint = /is_hidden|hidden_at|deleted_at|uploads_status_check/i.test(error.message)
      ? " Run supabase/PASTE_MEDIA_VISIBILITY.sql in Supabase."
      : "";
    return Response.json({ ok: false, error: `${error.message}${hint}` }, { status: 500 });
  }

  if (String(row.kind || "") === "beat") {
    await syncBeatVisibilityFromUpload(admin, {
      title: String(row.title || ""),
      action: "delete",
    });
  }
  if (String(row.kind || "") === "vault") {
    await syncReleaseVisibilityFromUpload(admin, {
      ...releaseMetaFromUpload(row),
      action: "delete",
    });
  }

  await writeAuditLog({
    actor: { id: auth.profile.id, email: auth.profile.email, role: auth.profile.role },
    action: "item_deleted",
    targetType: "uploads",
    targetId: id,
    before: {
      title: row.title,
      kind: row.kind,
      status: row.status,
      is_hidden: row.is_hidden ?? false,
      r2_key: row.r2_key,
    },
    after: {
      status: data.status,
      deleted_at: data.deleted_at,
      deletedKeys,
    },
    request,
  });

  revalidateStorefront();
  return Response.json({ ok: true, upload: data, deletedKeys });
}
