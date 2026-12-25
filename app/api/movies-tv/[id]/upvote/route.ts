import { enforceRateLimit } from "@/lib/rate-limit";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { friendlyDbError } from "@/lib/media-upload";
import { createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const limited = enforceRateLimit(request, "movies-tv-upvote", 20, 10 * 60 * 1000);
  if (limited) return limited;

  const banned = await requireUserNotBanned();
  if (!banned.ok) return Response.json({ ok: false, error: banned.error }, { status: banned.status });

  const { id } = await params;
  const suggestionId = id?.trim();
  if (!suggestionId) return Response.json({ ok: false, error: "Missing suggestion." }, { status: 400 });

  if (!hasServiceRoleKey()) {
    return Response.json(
      { ok: false, error: "[save] SUPABASE_SERVICE_ROLE_KEY missing — cannot update votes under RLS." },
      { status: 503 },
    );
  }
  const admin = createServiceRoleClient();
  if (!admin) {
    return Response.json({ ok: false, error: "[save] Studio desk is temporarily unavailable." }, { status: 503 });
  }

  const current = await admin
    .from("movie_tv_suggestions")
    .select("id,upvote_count")
    .eq("id", suggestionId)
    .maybeSingle();
  if (current.error) {
    return Response.json({ ok: false, error: `[save] ${friendlyDbError(current.error)}` }, { status: 500 });
  }
  if (!current.data) return Response.json({ ok: false, error: "Suggestion not found." }, { status: 404 });

  const nextCount = Number(current.data.upvote_count ?? 0) + 1;
  const { data, error } = await admin
    .from("movie_tv_suggestions")
    .update({ upvote_count: nextCount })
    .eq("id", suggestionId)
    .select("id,upvote_count")
    .single();

  if (error) {
    return Response.json({ ok: false, error: `[save] ${friendlyDbError(error)}` }, { status: 500 });
  }

  return Response.json({ ok: true, id: data.id, upvote_count: data.upvote_count });
}
