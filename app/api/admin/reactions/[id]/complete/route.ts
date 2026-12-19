import { requireAdminSession } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(_request: Request, { params }: Params) {
  const auth = await requireAdminSession("live_react_studio");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const { id } = await params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const now = new Date().toISOString();
  const { error } = await admin
    .from("reactions")
    .update({ status: "completed", completed_at: now })
    .eq("id", id);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  const { data: next } = await admin
    .from("reactions")
    .select(
      "id,artist_name,track_title,genre,location,bio,track_url,social_handle,status,created_at,completed_at,consent_public,feedback_focus",
    )
    .is("completed_at", null)
    .not("status", "ilike", "%complete%")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return Response.json({ ok: true, next: next ?? null });
}
