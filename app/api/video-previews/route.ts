import { extractR2Key, resolvePlayableUrl } from "@/lib/r2";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  applyPublicVisibilityFilterNoStatus,
  filterPubliclyVisible,
  withOptionalVisibility,
} from "@/lib/visibility";
import { createClientOrNull } from "@/utils/supabase/server";

export async function GET() {
  const client = (await createClientOrNull()) ?? createAdminClient();
  if (!client) return Response.json({ ok: true, previews: [] });

  const select =
    "id,title,category,aspect_ratio,video_url,thumbnail_url,is_featured,sort_order,created_at,case_format,case_deliverables,case_turnaround,case_result,og_title,og_description,og_image_url,r2_key,is_hidden,hidden_at,deleted_at";
  const selectCore =
    "id,title,category,aspect_ratio,video_url,thumbnail_url,is_featured,sort_order,created_at,case_format,case_deliverables,case_turnaround,case_result,og_title,og_description,og_image_url,r2_key";

  const result = await withOptionalVisibility({
    withVisibility: () =>
      applyPublicVisibilityFilterNoStatus(
        client
          .from("video_previews")
          .select(select)
          .eq("is_featured", true)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: false })
          .limit(48),
      ),
    withoutVisibility: () =>
      client
        .from("video_previews")
        .select(selectCore)
        .eq("is_featured", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false })
        .limit(48),
  });

  if (result.error) {
    // Table may not exist until migration is applied — fail soft for the storefront.
    console.error("[video-previews]", result.error);
    return Response.json({ ok: true, previews: [] });
  }

  type PreviewRow = {
    id: string;
    title: string;
    category: string;
    aspect_ratio: string;
    video_url: string;
    thumbnail_url: string | null;
    is_featured: boolean;
    sort_order?: number;
    created_at: string;
    case_format?: string | null;
    case_deliverables?: string | null;
    case_turnaround?: string | null;
    case_result?: string | null;
    og_title?: string | null;
    og_description?: string | null;
    og_image_url?: string | null;
    r2_key?: string | null;
    is_hidden?: boolean | null;
    hidden_at?: string | null;
    deleted_at?: string | null;
  };

  const previews = await Promise.all(
    filterPubliclyVisible(result.data as PreviewRow[]).map(async (row) => {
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
