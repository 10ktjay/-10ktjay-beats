import { requireAdminSession } from "@/lib/auth/require-admin";
import { createAdminClient, createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(_request: Request, { params }: Params) {
  const auth = await requireAdminSession("live_react_studio");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  if (!hasServiceRoleKey()) {
    return Response.json(
      { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY is missing — cannot mark completed." },
      { status: 503 },
    );
  }

  const { id } = await params;
  const admin = createServiceRoleClient() ?? createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const now = new Date().toISOString();
  const { data, error } = await admin
    .from("reactions")
    .update({ status: "completed", completed_at: now })
    .eq("id", id)
    .select("id,status,completed_at")
    .maybeSingle();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  if (!data) return Response.json({ ok: false, error: "Reaction not found." }, { status: 404 });

  const { data: next } = await admin
    .from("reactions")
    .select(
      "id,artist_name,track_title,genre,location,bio,track_url,social_handle,status,created_at,completed_at,consent_public,feedback_focus",
    )
    .neq("status", "completed")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return Response.json({ ok: true, status: "completed", next: next ?? null });
}
