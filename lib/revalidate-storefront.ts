import { revalidatePath } from "next/cache";

/** Bust homepage + vault after OCC upload/edit/delete/reorder. */
export function revalidateStorefront() {
  try {
    revalidatePath("/");
    revalidatePath("/beats");
    revalidatePath("/vault");
    revalidatePath("/members/vault");
    revalidatePath("/book");
    revalidatePath("/api/catalog");
    revalidatePath("/api/video-previews");
    // Layout-level bust so nested vault RSC trees drop stale release lists.
    revalidatePath("/", "layout");
    revalidatePath("/vault", "page");
    revalidatePath("/members/vault", "page");
  } catch (err) {
    console.info("[revalidate:storefront]", err instanceof Error ? err.message : err);
  }
}
