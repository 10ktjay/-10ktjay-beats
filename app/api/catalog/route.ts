import { connection } from "next/server";
import { loadStorefrontCatalog } from "@/lib/storefront-catalog";

/** Public storefront catalog — published uploads + beats. No demo placeholders. */
export async function GET() {
  await connection();
  try {
    const catalog = await loadStorefrontCatalog();
    return Response.json(
      { ok: true, ...catalog },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[catalog]", err instanceof Error ? err.message : err);
    return Response.json(
      { ok: true, beats: [], packs: [], photos: [], error: "Catalog temporarily unavailable." },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }
}
