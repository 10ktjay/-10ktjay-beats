import type { SupabaseClient } from "@supabase/supabase-js";
import { hidePatch, restorePatch, softDeleteRowPatch } from "@/lib/visibility";

function slugFromTitle(title: string) {
  return (
    title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || null
  );
}

/** Mirror OCC hide/restore/delete onto the `beats` catalog row matched by title slug. */
export async function syncBeatVisibilityFromUpload(
  admin: SupabaseClient,
  opts: {
    title: string;
    action: "hide" | "restore" | "delete";
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const slug = slugFromTitle(opts.title.trim() || "");
  if (!slug) return { ok: true };

  const patch =
    opts.action === "hide"
      ? { ...hidePatch(), is_published: false }
      : opts.action === "restore"
        ? { ...restorePatch(), is_published: true }
        : { ...softDeleteRowPatch(), is_published: false };

  const { error } = await admin.from("beats").update(patch).eq("slug", slug);
  if (!error) return { ok: true };

  // Columns may lag — ignore missing visibility columns; surface other errors.
  const lower = error.message.toLowerCase();
  if (
    lower.includes("is_hidden") ||
    lower.includes("hidden_at") ||
    lower.includes("deleted_at") ||
    lower.includes("does not exist") ||
    lower.includes("schema cache")
  ) {
    console.error("[sync-beat-visibility] skipped (schema lag):", error.message);
    return { ok: true };
  }
  console.error("[sync-beat-visibility]", error.message);
  return { ok: false, error: error.message };
}
