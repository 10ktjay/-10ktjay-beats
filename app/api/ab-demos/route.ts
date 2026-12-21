import { extractR2Key, resolvePlayableUrl } from "@/lib/r2";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

export async function GET() {
  const client = (await createClientOrNull()) ?? createAdminClient();
  if (!client) return Response.json({ ok: true, demo: null });

  const { data, error } = await client
    .from("ab_demos")
    .select("id,title,raw_url,master_url,is_active,created_at,raw_r2_key,master_r2_key")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[ab-demos]", error.message);
    return Response.json({ ok: true, demo: null });
  }

  if (!data) return Response.json({ ok: true, demo: null });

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
