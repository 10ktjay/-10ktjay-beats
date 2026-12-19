import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

export async function GET() {
  const client = (await createClientOrNull()) ?? createAdminClient();
  if (!client) return Response.json({ ok: true, demo: null });

  const { data, error } = await client
    .from("ab_demos")
    .select("id,title,raw_url,master_url,is_active,created_at")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[ab-demos]", error.message);
    return Response.json({ ok: true, demo: null });
  }

  return Response.json({ ok: true, demo: data ?? null });
}
