import { connection } from "next/server";
import { QUEUE_SKIP_FEE } from "@/lib/catalog";
import { DEFAULT_PODCAST_CATALOG, publicPodcastCatalog } from "@/lib/podcast";
import { loadPodcastCatalog, loadQueueSkipFee } from "@/lib/podcast-server";
import { createAdminClient } from "@/lib/supabase/admin";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  await connection();
  const admin = createAdminClient();
  if (!admin) {
    return Response.json(
      { ok: true, podcast: publicPodcastCatalog(DEFAULT_PODCAST_CATALOG, QUEUE_SKIP_FEE) },
      { headers },
    );
  }
  try {
    const [catalog, queueSkipFee] = await Promise.all([loadPodcastCatalog(admin), loadQueueSkipFee(admin)]);
    return Response.json({ ok: true, podcast: publicPodcastCatalog(catalog, queueSkipFee) }, { headers });
  } catch (err) {
    console.error("[podcast]", err instanceof Error ? err.message : err);
    return Response.json(
      { ok: false, error: "Podcast pricing is unavailable right now." },
      { status: 503, headers },
    );
  }
}
