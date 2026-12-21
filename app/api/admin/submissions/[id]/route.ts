import { requireSubmissionOwnerClient } from "@/lib/auth/require-submission-owner";
import { writeAuditLog } from "@/lib/audit-log";
import {
  hubTableForKind,
  mergeReactionMedia,
  parseHubKind,
  parseMediaAttachments,
} from "@/lib/hub";
import { deleteFromR2, extractR2Key } from "@/lib/r2";
import { revalidateReactHub } from "@/lib/revalidate-storefront";
import { softDeleteRowPatch } from "@/lib/visibility";

type Params = { params: Promise<{ id: string }> };

/**
 * Soft-delete a hub submission (owner / admin / moderation_users).
 * Sets deleted_at (+ hide flags), best-effort removes R2 objects, audits actor.
 */
export async function DELETE(request: Request, { params }: Params) {
  const { id: rawId } = await params;
  const id = rawId?.trim();
  const kind = parseHubKind(new URL(request.url).searchParams.get("kind"));

  if (!id || !kind) {
    return Response.json(
      { ok: false, error: "id and kind query param are required (kind=reaction|qa|story)." },
      { status: 400 },
    );
  }

  const gate = await requireSubmissionOwnerClient();
  if (!gate.ok) {
    return Response.json({ ok: false, error: gate.error }, { status: gate.status });
  }

  const table = hubTableForKind(kind);
  const selectCols =
    kind === "reaction"
      ? "id,media_attachments,track_url,is_hidden,hidden_at,deleted_at,status"
      : "id,media_attachments,is_hidden,hidden_at,deleted_at,status";

  const { data: row, error: readError } = await gate.admin
    .from(table)
    .select(selectCols)
    .eq("id", id)
    .maybeSingle();

  if (readError) {
    console.error("[submissions:delete:read]", readError.message);
    const missing =
      /is_hidden|hidden_at|deleted_at/i.test(readError.message)
        ? "Missing visibility columns. Run supabase/PASTE_REACT_MAP_VISIBILITY.sql in Supabase."
        : "Could not load submission for delete.";
    return Response.json({ ok: false, error: missing }, { status: 500 });
  }
  if (!row) {
    return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
  }
  if ((row as { deleted_at?: string | null }).deleted_at) {
    return Response.json({ ok: true, id, kind, alreadyDeleted: true, actor: gate.profile.email });
  }

  const media =
    kind === "reaction"
      ? mergeReactionMedia(
          (row as { media_attachments?: unknown }).media_attachments,
          (row as { track_url?: string | null }).track_url,
        )
      : parseMediaAttachments((row as { media_attachments?: unknown }).media_attachments);

  const keys = new Set<string>();
  for (const item of media) {
    const key = item.r2_key || extractR2Key(item.url);
    if (key) keys.add(key);
  }
  if (kind === "reaction") {
    const trackKey = extractR2Key((row as { track_url?: string | null }).track_url);
    if (trackKey) keys.add(trackKey);
  }

  const r2Deleted: string[] = [];
  for (const key of keys) {
    if (await deleteFromR2(key)) r2Deleted.push(key);
  }

  const patch = softDeleteRowPatch();
  const { data, error: deleteError } = await gate.admin
    .from(table)
    .update(patch)
    .eq("id", id)
    .select("id,is_hidden,hidden_at,deleted_at")
    .maybeSingle();

  if (deleteError) {
    console.error("[submissions:delete]", deleteError.message);
    return Response.json(
      {
        ok: false,
        error:
          /is_hidden|hidden_at|deleted_at/i.test(deleteError.message)
            ? "Missing visibility columns. Run supabase/PASTE_REACT_MAP_VISIBILITY.sql in Supabase."
            : "Could not delete that submission. Try again.",
      },
      { status: 500 },
    );
  }
  if (!data) {
    return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
  }

  await writeAuditLog({
    actor: {
      id: gate.profile.id,
      email: gate.profile.email,
      role: gate.profile.role,
    },
    action: "submission_deleted",
    targetType: table,
    targetId: id,
    before: {
      is_hidden: (row as { is_hidden?: boolean | null }).is_hidden ?? null,
      hidden_at: (row as { hidden_at?: string | null }).hidden_at ?? null,
      deleted_at: null,
      status: (row as { status?: string | null }).status ?? null,
    },
    after: {
      is_hidden: data.is_hidden ?? true,
      hidden_at: data.hidden_at ?? null,
      deleted_at: data.deleted_at ?? null,
      kind,
      r2Deleted: r2Deleted.length,
    },
    request,
  });

  revalidateReactHub();

  return Response.json({
    ok: true,
    id,
    kind,
    r2Deleted: r2Deleted.length,
    deletedAt: data.deleted_at,
    actor: gate.profile.email,
  });
}
