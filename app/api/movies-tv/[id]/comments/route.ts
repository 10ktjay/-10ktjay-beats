import { enforceRateLimit } from "@/lib/rate-limit";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { displayHandle } from "@/lib/community-options";
import { friendlyDbError } from "@/lib/media-upload";
import { createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const limited = enforceRateLimit(request, "movies-tv-comment", 12, 10 * 60 * 1000);
  if (limited) return limited;

  const banned = await requireUserNotBanned();
  if (!banned.ok) return Response.json({ ok: false, error: banned.error }, { status: banned.status });

  const { id } = await params;
  const suggestionId = id?.trim();
  if (!suggestionId) return Response.json({ ok: false, error: "Missing suggestion." }, { status: 400 });

  const body = (await request.json().catch(() => null)) as {
    authorName?: string;
    comment?: string;
  } | null;
  if (!body) return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });

  const authorName = displayHandle(body.authorName);
  const comment = String(body.comment ?? "").trim();
  if (!comment) return Response.json({ ok: false, error: "Add a comment." }, { status: 400 });

  if (!hasServiceRoleKey()) {
    return Response.json(
      { ok: false, error: "[save] SUPABASE_SERVICE_ROLE_KEY missing — cannot write movie_tv_comments under RLS." },
      { status: 503 },
    );
  }
  const admin = createServiceRoleClient();
  if (!admin) {
    return Response.json({ ok: false, error: "[save] Studio desk is temporarily unavailable." }, { status: 503 });
  }

  const suggestion = await admin.from("movie_tv_suggestions").select("id").eq("id", suggestionId).maybeSingle();
  if (suggestion.error) {
    return Response.json({ ok: false, error: `[save] ${friendlyDbError(suggestion.error)}` }, { status: 500 });
  }
  if (!suggestion.data) return Response.json({ ok: false, error: "Suggestion not found." }, { status: 404 });

  const { data, error } = await admin
    .from("movie_tv_comments")
    .insert({
      suggestion_id: suggestionId,
      author_name: authorName,
      body: comment,
    })
    .select("id,suggestion_id,author_name,body,created_at")
    .single();

  if (error) {
    return Response.json({ ok: false, error: `[save] ${friendlyDbError(error)}` }, { status: 500 });
  }

  return Response.json({ ok: true, comment: data });
}
