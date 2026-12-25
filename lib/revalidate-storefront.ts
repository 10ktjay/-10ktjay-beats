import { revalidatePath } from "next/cache";

/** Bust homepage + vault after OCC upload/edit/delete/reorder. */
export function revalidateStorefront() {
  try {
    revalidatePath("/");
    revalidatePath("/beats");
    revalidatePath("/vault");
    revalidatePath("/merch");
    revalidatePath("/members/vault");
    revalidatePath("/book");
    revalidatePath("/api/catalog");
    revalidatePath("/api/site/content");
    revalidatePath("/api/video-previews");
    // Layout-level bust so nested vault RSC trees drop stale release lists.
    revalidatePath("/", "layout");
    revalidatePath("/vault", "page");
    revalidatePath("/members/vault", "page");
  } catch (err) {
    console.info("[revalidate:storefront]", err instanceof Error ? err.message : err);
  }
}

/** Bust public map + live desk after hide/delete/visibility changes. */
export function revalidateReactHub() {
  try {
    revalidatePath("/react");
    revalidatePath("/admin/live-react");
    revalidatePath("/api/hub/feed");
  } catch (err) {
    console.info("[revalidate:react-hub]", err instanceof Error ? err.message : err);
  }
}
