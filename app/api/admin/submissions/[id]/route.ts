import { requireSubmissionOwnerClient } from "@/lib/auth/require-submission-owner";
import {
  hubTableForKind,
  mergeReactionMedia,
  parseHubKind,
  parseMediaAttachments,
} from "@/lib/hub";
import { deleteFromR2, extractR2Key } from "@/lib/r2";

type Params = { params: Promise<{ id: string }> };

/**
 * Permanently delete a hub submission (Master Owner + service role).
 * Best-effort removes associated R2 objects from media_attachments / track_url.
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
      ? "id,media_attachments,track_url"
      : "id,media_attachments";

  const { data: row, error: readError } = await gate.admin
    .from(table)
    .select(selectCols)
    .eq("id", id)
    .maybeSingle();

  if (readError) {
    console.error("[submissions:delete:read]", readError.message);
    return Response.json({ ok: false, error: "Could not load submission for delete." }, { status: 500 });
  }
  if (!row) {
    return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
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

  const { error: deleteError } = await gate.admin.from(table).delete().eq("id", id);
  if (deleteError) {
    console.error("[submissions:delete]", deleteError.message);
    return Response.json({ ok: false, error: "Could not delete that submission. Try again." }, { status: 500 });
  }

  return Response.json({
    ok: true,
    id,
    kind,
    r2Deleted: r2Deleted.length,
    actor: gate.profile.email,
  });
}
