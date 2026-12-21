import type { SupabaseClient } from "@supabase/supabase-js";
import { hidePatch, restorePatch, softDeleteRowPatch } from "@/lib/visibility";

type SyncOpts = {
  title: string;
  action: "hide" | "restore" | "delete";
  /** Preferred: release id stored on uploads.metadata.release_id at publish time. */
  releaseId?: string | null;
  /** Optional vault type from uploads.metadata.release_type (beat_tape, mixtape, …). */
  releaseType?: string | null;
};

/**
 * Mirror OCC hide/restore/delete onto `releases` rows that back /vault.
 * Upload Center writes vault items into both `uploads` and `releases`; without
 * this sync, deleting an upload leaves the Beat tape visible on /vault.
 */
export async function syncReleaseVisibilityFromUpload(
  admin: SupabaseClient,
  opts: SyncOpts,
): Promise<{ ok: true; matched: number } | { ok: false; error: string }> {
  const patch =
    opts.action === "hide"
      ? { ...hidePatch(), is_published: false }
      : opts.action === "restore"
        ? { ...restorePatch(), is_published: true }
        : { ...softDeleteRowPatch(), is_published: false };

  const releaseId = typeof opts.releaseId === "string" ? opts.releaseId.trim() : "";
  if (releaseId) {
    const { error, count } = await admin
      .from("releases")
      .update(patch, { count: "exact" })
      .eq("id", releaseId);
    if (!error) return { ok: true, matched: count ?? 0 };
    if (isSchemaLag(error.message)) {
      // Fall through to title match with published-only unpublish fallback.
      const fallback = await unpublishById(admin, releaseId);
      if (fallback.ok) return fallback;
      console.error("[sync-release-visibility] schema lag on id:", error.message);
      return { ok: true, matched: 0 };
    }
    console.error("[sync-release-visibility]", error.message);
    return { ok: false, error: error.message };
  }

  const title = opts.title.trim();
  if (!title) return { ok: true, matched: 0 };

  let query = admin.from("releases").update(patch, { count: "exact" }).ilike("title", title);
  const releaseType = typeof opts.releaseType === "string" ? opts.releaseType.trim() : "";
  if (releaseType) query = query.eq("type", releaseType);

  const { error, count } = await query;
  if (!error) return { ok: true, matched: count ?? 0 };

  if (isSchemaLag(error.message)) {
    const fallback = await unpublishByTitle(admin, title, releaseType || null);
    if (fallback.ok) return fallback;
    console.error("[sync-release-visibility] schema lag on title:", error.message);
    return { ok: true, matched: 0 };
  }

  console.error("[sync-release-visibility]", error.message);
  return { ok: false, error: error.message };
}

async function unpublishById(admin: SupabaseClient, id: string) {
  const { error, count } = await admin
    .from("releases")
    .update({ is_published: false }, { count: "exact" })
    .eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  return { ok: true as const, matched: count ?? 0 };
}

async function unpublishByTitle(admin: SupabaseClient, title: string, releaseType: string | null) {
  let query = admin.from("releases").update({ is_published: false }, { count: "exact" }).ilike("title", title);
  if (releaseType) query = query.eq("type", releaseType);
  const { error, count } = await query;
  if (error) return { ok: false as const, error: error.message };
  return { ok: true as const, matched: count ?? 0 };
}

function isSchemaLag(message: string) {
  const lower = message.toLowerCase();
  return (
    lower.includes("is_hidden") ||
    lower.includes("hidden_at") ||
    lower.includes("deleted_at") ||
    lower.includes("does not exist") ||
    lower.includes("schema cache") ||
    lower.includes("could not find")
  );
}
