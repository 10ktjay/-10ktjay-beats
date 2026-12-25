import { connection } from "next/server";
import { loadHomeHighlights } from "@/lib/home-highlights";

export async function GET() {
  await connection();
  try {
    const highlights = await loadHomeHighlights();
    return Response.json(
      { ok: true, ...highlights },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[home:highlights]", err instanceof Error ? err.message : err);
    return Response.json(
      {
        ok: true,
        stats: { beats: 0, packs: 0, previews: 0, publicReactions: 0, faqs: 0, packages: 0 },
        carousel: [],
        testimonials: [],
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}
