import { requireAdminSession, requireAnyPermission } from "@/lib/auth/require-admin";
import { writeAuditLog } from "@/lib/audit-log";
import { applyPrimaryAsPreviewMetadata } from "@/lib/beat-preview";
import { applyPreviewClipValidation } from "@/lib/preview-clip-validate";
import { createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { publicUrlForKey } from "@/lib/r2";
import { revalidateStorefront } from "@/lib/revalidate-storefront";
import { syncBeatFromUpload } from "@/lib/sync-beat-from-upload";

const KINDS = ["beat", "pack", "vault", "photo"] as const;
type UploadKind = (typeof KINDS)[number];

function requireServiceAdmin() {
  if (!hasServiceRoleKey()) {
    return {
      error: Response.json(
        {
          ok: false,
          error:
            "SUPABASE_SERVICE_ROLE_KEY missing — admin uploads need the service role to write past RLS.",
        },
        { status: 503 },
      ),
      admin: null as ReturnType<typeof createServiceRoleClient>,
    };
  }
  const admin = createServiceRoleClient();
  if (!admin) {
    return {
      error: Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 }),
      admin: null as ReturnType<typeof createServiceRoleClient>,
    };
  }
  return { error: null, admin };
}

export async function GET(request: Request) {
  const auth = await requireAnyPermission(["beats_view","beats_edit"]);
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const gate = requireServiceAdmin();
  if (gate.error) return gate.error;
  const admin = gate.admin!;

  const url = new URL(request.url);
  const hiddenOnly = url.searchParams.get("hidden") === "1" || url.searchParams.get("filter") === "hidden";
  const includeDeleted = url.searchParams.get("deleted") === "1";

  const selectFull =
    "id,kind,title,metadata,r2_key,cover_url,preview_url,status,sort_order,created_at,is_hidden,hidden_at,deleted_at";
  const selectCore = "id,kind,title,metadata,r2_key,cover_url,preview_url,status,sort_order,created_at";

  let query = admin
    .from("uploads")
    .select(selectFull)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(150);

  if (hiddenOnly) {
    query = query.eq("is_hidden", true).is("deleted_at", null);
  } else if (!includeDeleted) {
    query = query.is("deleted_at", null).neq("status", "deleted");
  }

  const { data, error } = await query;

  if (error) {
    // Schema lag: fall back without visibility columns.
    const fallback = await admin
      .from("uploads")
      .select(selectCore)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(150);
    if (fallback.error) return Response.json({ ok: false, error: fallback.error.message }, { status: 500 });
    return Response.json({
      ok: true,
      uploads: fallback.data ?? [],
      warning: "Visibility columns missing — run PASTE_MEDIA_VISIBILITY.sql for Hide/Delete.",
    });
  }

  return Response.json({ ok: true, uploads: data ?? [] });
}

/**
 * JSON after direct R2 uploads:
 * { kind, title, status, metadata, fileKey?, previewKey?, layersPreviewKey?, coverKey?, fileUrl?, previewUrl?, layersPreviewUrl?, coverUrl? }
 */
export async function POST(request: Request) {
  const auth = await requireAdminSession("beats_edit");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const gate = requireServiceAdmin();
  if (gate.error) return gate.error;
  const admin = gate.admin!;

  const body = (await request.json().catch(() => null)) as {
    kind?: string;
    title?: string;
    status?: string;
    metadata?: Record<string, unknown>;
    fileKey?: string;
    previewKey?: string;
    layersPreviewKey?: string;
    coverKey?: string;
    fileUrl?: string;
    previewUrl?: string;
    layersPreviewUrl?: string;
    coverUrl?: string;
  } | null;

  const kind = String(body?.kind ?? "").trim() as UploadKind;
  const title = String(body?.title ?? "").trim();
  const status = String(body?.status ?? "draft").trim() === "published" ? "published" : "draft";
  let metadata = body?.metadata && typeof body.metadata === "object" ? { ...body.metadata } : {};

  if (!KINDS.includes(kind)) return Response.json({ ok: false, error: "Invalid kind." }, { status: 400 });
  if (title.length < 2) return Response.json({ ok: false, error: "Title required." }, { status: 400 });

  const fileKey = String(body?.fileKey ?? "").trim();
  let previewKey = String(body?.previewKey ?? "").trim();
  const layersPreviewKey = String(body?.layersPreviewKey ?? "").trim();
  const coverKey = String(body?.coverKey ?? "").trim();

  let previewUrl = String(body?.previewUrl ?? "").trim() || null;
  let coverUrl = String(body?.coverUrl ?? "").trim() || null;
  let r2Key: string | null = fileKey || null;

  // Separate preview upload, or tag streamable primary audio as the preview (OCC copy).
  const primaryAsPreview = applyPrimaryAsPreviewMetadata({
    kind,
    fileKey,
    previewKey,
    previewUrl,
    metadata,
  });
  metadata = primaryAsPreview.metadata;
  previewKey = primaryAsPreview.previewKey;
  previewUrl = primaryAsPreview.previewUrl;

  if (previewKey && !previewUrl) {
    previewUrl = publicUrlForKey(previewKey) || `r2://${previewKey}`;
  }
  if (layersPreviewKey) {
    metadata.layers_preview_r2_key = layersPreviewKey;
    metadata.layers_preview_url =
      String(body?.layersPreviewUrl ?? "").trim() ||
      publicUrlForKey(layersPreviewKey) ||
      `r2://${layersPreviewKey}`;
    metadata.preview_mode_enabled = true;
  }
  if (coverKey) {
    coverUrl = String(body?.coverUrl ?? "").trim() || publicUrlForKey(coverKey) || `r2://${coverKey}`;
    metadata.cover_r2_key = coverKey;
  }

  const clipValidated = applyPreviewClipValidation(metadata, kind);
  metadata = clipValidated.metadata;

  if (kind !== "photo" && !fileKey && !previewUrl) {
    return Response.json(
      { ok: false, error: "fileKey required — upload the primary file via /api/admin/r2/presign first." },
      { status: 400 },
    );
  }
  if (kind === "photo" && !coverKey && !fileKey) {
    return Response.json({ ok: false, error: "coverKey or fileKey required for photo uploads." }, { status: 400 });
  }

  const { data, error } = await admin
    .from("uploads")
    .insert({
      uploader_id: auth.profile.id,
      kind,
      title,
      metadata,
      r2_key: r2Key || coverKey || null,
      cover_url: coverUrl,
      preview_url: previewUrl || coverUrl,
      status,
      sort_order: Math.floor(Date.now() / 1000),
    })
    .select("id,kind,title,status,sort_order,created_at")
    .single();

  if (error) return Response.json({ ok: false, error: `Supabase uploads insert: ${error.message}` }, { status: 500 });

  if (kind === "beat" && status === "published") {
    const synced = await syncBeatFromUpload(admin, {
      title,
      status,
      cover_url: coverUrl,
      preview_url: previewUrl || String(body?.fileUrl ?? "").trim() || publicUrlForKey(fileKey) || null,
      r2_key: r2Key,
      metadata,
    });
    if (!synced.ok) {
      return Response.json(
        {
          ok: true,
          upload: data,
          warning: `Upload saved, but beats upsert failed: ${synced.error}`,
        },
        { status: 200 },
      );
    }
  }

  if (kind === "vault" && status === "published") {
    const { data: releaseRow, error: releaseError } = await admin
      .from("releases")
      .insert({
        creator_id: auth.profile.id,
        title,
        type: String(metadata.release_type ?? "beat_tape"),
        cover_url: coverUrl,
        release_date: new Date().toISOString().slice(0, 10),
        min_tier: String(metadata.min_tier ?? "free"),
        is_published: true,
      })
      .select("id")
      .single();
    if (releaseError) {
      return Response.json(
        {
          ok: true,
          upload: data,
          warning: `Upload saved, but releases insert failed: ${releaseError.message}`,
        },
        { status: 200 },
      );
    }
    // Link upload ↔ release so Hide/Delete can update the row /vault reads.
    if (releaseRow?.id) {
      const linkedMeta = { ...metadata, release_id: releaseRow.id };
      const { error: linkError } = await admin
        .from("uploads")
        .update({ metadata: linkedMeta })
        .eq("id", data.id);
      if (linkError) {
        console.error("[uploads:vault] release_id link failed:", linkError.message);
      } else {
        metadata = linkedMeta;
      }
    }
  }

  if (clipValidated.applied) {
    await writeAuditLog({
      actor: { id: auth.profile.id, email: auth.profile.email, role: auth.profile.role },
      action: "preview_window.update",
      targetType: "uploads",
      targetId: data.id,
      before: null,
      after: clipValidated.clip,
      request,
    });
  }

  revalidateStorefront();
  return Response.json({ ok: true, upload: data });
}
