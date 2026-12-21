import { extractR2Key, resolvePlayableUrl } from "@/lib/r2";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

export async function GET() {
  const client = (await createClientOrNull()) ?? createAdminClient();
  if (!client) return Response.json({ ok: true, previews: [] });

  const { data, error } = await client
    .from("video_previews")
    .select(
      "id,title,category,aspect_ratio,video_url,thumbnail_url,is_featured,sort_order,created_at,case_format,case_deliverables,case_turnaround,case_result,og_title,og_description,og_image_url,r2_key",
    )
    .eq("is_featured", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(48);

  if (error) {
    // Table may not exist until migration is applied — fail soft for the storefront.
    console.error("[video-previews]", error.message);
    return Response.json({ ok: true, previews: [] });
  }

  const previews = await Promise.all(
    (data ?? []).map(async (row) => {
      const videoKey = (typeof row.r2_key === "string" && row.r2_key) || extractR2Key(row.video_url);
      const thumbKey = extractR2Key(row.thumbnail_url);
      const video_url = (await resolvePlayableUrl(row.video_url, videoKey)) || row.video_url;
      const thumbnail_url =
        (await resolvePlayableUrl(row.thumbnail_url, thumbKey)) || row.thumbnail_url;
      const og_image_url = row.og_image_url
        ? (await resolvePlayableUrl(row.og_image_url, extractR2Key(row.og_image_url))) || row.og_image_url
        : row.og_image_url;
      const { r2_key: _r2, ...rest } = row;
      return { ...rest, video_url, thumbnail_url, og_image_url };
    }),
  );

  return Response.json({ ok: true, previews });
}
