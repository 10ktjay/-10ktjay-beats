import { connection } from "next/server";
import { QUEUE_SKIP_FEE } from "@/lib/catalog";
import { DEFAULT_PODCAST_CATALOG, publicPodcastCatalog } from "@/lib/podcast";
import { loadPodcastCatalog, loadQueueSkipFee } from "@/lib/podcast-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { extraRevisionFee, livePodcastCatalog, loadOverrides, loadStudioConfig } from "@/lib/studio/server-config";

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
    const [catalog, queueSkipFee, overrides, config] = await Promise.all([
      loadPodcastCatalog(admin),
      loadQueueSkipFee(admin),
      loadOverrides(admin),
      loadStudioConfig(admin),
    ]);
    const podcast = publicPodcastCatalog(livePodcastCatalog(catalog, overrides, config), queueSkipFee, extraRevisionFee(config));
    return Response.json({ ok: true, podcast }, { headers });
  } catch (err) {
    console.error("[podcast]", err instanceof Error ? err.message : err);
    return Response.json(
      { ok: false, error: "Podcast pricing is unavailable right now." },
      { status: 503, headers },
    );
  }
}
