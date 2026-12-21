import { requireAdminSession } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const auth = await requireAdminSession("moderation_users");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const filter = new URL(request.url).searchParams.get("filter") ?? "queued";
  let query = admin
    .from("reactions")
    .select(
      "id,artist_name,track_title,genre,location,location_text,lat,lng,bio,track_url,social_handle,status,created_at,completed_at,consent_public,feedback_focus",
    )
    .order("created_at", { ascending: true })
    .limit(100);

  if (filter === "completed") {
    query = query.or("status.ilike.%complete%,completed_at.not.is.null");
  } else {
    query = query.is("completed_at", null).not("status", "ilike", "%complete%");
  }

  const { data, error } = await query;
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  return Response.json({ ok: true, reactions: data ?? [] });
}
