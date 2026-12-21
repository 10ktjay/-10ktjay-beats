import { extractR2Key, resolvePlayableUrl } from "@/lib/r2";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  applyPublicVisibilityFilterNoStatus,
  isPubliclyVisible,
  withOptionalVisibility,
} from "@/lib/visibility";
import { createClientOrNull } from "@/utils/supabase/server";

export async function GET() {
  const client = (await createClientOrNull()) ?? createAdminClient();
  if (!client) return Response.json({ ok: true, demo: null });

  const select =
    "id,title,raw_url,master_url,is_active,created_at,raw_r2_key,master_r2_key,is_hidden,hidden_at,deleted_at";
  const selectCore = "id,title,raw_url,master_url,is_active,created_at,raw_r2_key,master_r2_key";

  const result = await withOptionalVisibility({
    withVisibility: () =>
      applyPublicVisibilityFilterNoStatus(
        client
          .from("ab_demos")
          .select(select)
          .eq("is_active", true)
          .order("created_at", { ascending: false })
          .limit(1),
      ),
    withoutVisibility: () =>
      client
        .from("ab_demos")
        .select(selectCore)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(1),
  });

  if (result.error) {
    console.error("[ab-demos]", result.error);
    return Response.json({ ok: true, demo: null });
  }

  const data = result.data[0] as {
    id: string;
    title: string;
    raw_url: string;
    master_url: string;
    is_active: boolean;
    created_at: string;
    raw_r2_key?: string | null;
    master_r2_key?: string | null;
    is_hidden?: boolean | null;
    hidden_at?: string | null;
    deleted_at?: string | null;
  } | undefined;
  if (!data || !isPubliclyVisible(data)) return Response.json({ ok: true, demo: null });

  const rawKey =
    (typeof data.raw_r2_key === "string" && data.raw_r2_key) || extractR2Key(data.raw_url);
  const masterKey =
    (typeof data.master_r2_key === "string" && data.master_r2_key) || extractR2Key(data.master_url);
  const raw_url = (await resolvePlayableUrl(data.raw_url, rawKey)) || data.raw_url;
  const master_url = (await resolvePlayableUrl(data.master_url, masterKey)) || data.master_url;

  return Response.json({
    ok: true,
    demo: {
      id: data.id,
      title: data.title,
      raw_url,
      master_url,
      is_active: data.is_active,
      created_at: data.created_at,
    },
  });
}
