import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

export async function GET() {
  const client = (await createClientOrNull()) ?? createAdminClient();
  if (!client) return Response.json({ ok: true, previews: [] });

  const { data, error } = await client
    .from("video_previews")
    .select(
      "id,title,category,aspect_ratio,video_url,thumbnail_url,is_featured,sort_order,created_at,case_format,case_deliverables,case_turnaround,case_result,og_title,og_description,og_image_url",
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

  return Response.json({ ok: true, previews: data ?? [] });
}
