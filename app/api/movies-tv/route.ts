import { connection } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import {
  displayHandle,
  isMovieTvGenre,
  isMovieTvType,
} from "@/lib/community-options";
import { isHttpUrl } from "@/lib/format";
import { friendlyDbError } from "@/lib/media-upload";
import { createAdminClient, createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";

const SUGGESTION_COLS = "id,title,kind,genre,author_name,note,link,upvote_count,created_at";
const COMMENT_COLS = "id,suggestion_id,author_name,body,created_at";

function missingTable(message: string) {
  const lower = message.toLowerCase();
  return (
    lower.includes("movie_tv_suggestions") ||
    lower.includes("movie_tv_comments") ||
    lower.includes("schema cache") ||
    lower.includes("does not exist")
  );
}

export async function GET(request: Request) {
  await connection();
  const sort = new URL(request.url).searchParams.get("sort") === "voted" ? "voted" : "newest";
  const client = createServiceRoleClient() ?? createAdminClient();
  if (!client) {
    return Response.json({ ok: false, error: "Database client unavailable.", suggestions: [] }, { status: 503 });
  }

  let query = client.from("movie_tv_suggestions").select(SUGGESTION_COLS).limit(80);
  query =
    sort === "voted"
      ? query.order("upvote_count", { ascending: false }).order("created_at", { ascending: false })
      : query.order("created_at", { ascending: false });

  const { data: suggestions, error } = await query;
  if (error) {
    const hint = missingTable(error.message)
      ? "Run supabase/PASTE_MOVIE_TV_AND_STORY_TIMES.sql in Supabase."
      : error.message;
    return Response.json(
      { ok: false, error: hint, suggestions: [] },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  const ids = (suggestions ?? []).map((row) => row.id);
  const commentsBySuggestion = new Map<string, Array<Record<string, unknown>>>();
  if (ids.length) {
    const comments = await client
      .from("movie_tv_comments")
      .select(COMMENT_COLS)
      .in("suggestion_id", ids)
      .order("created_at", { ascending: true });
    if (comments.error) {
      const hint = missingTable(comments.error.message)
        ? "Run supabase/PASTE_MOVIE_TV_AND_STORY_TIMES.sql in Supabase."
        : comments.error.message;
      return Response.json(
        { ok: false, error: hint, suggestions: [] },
        { status: 500, headers: { "Cache-Control": "no-store" } },
      );
    }
    for (const row of comments.data ?? []) {
      const key = String(row.suggestion_id);
      const list = commentsBySuggestion.get(key) ?? [];
      list.push(row);
      commentsBySuggestion.set(key, list);
    }
  }

  return Response.json(
    {
      ok: true,
      suggestions: (suggestions ?? []).map((row) => {
        const comments = commentsBySuggestion.get(String(row.id)) ?? [];
        return {
          ...row,
          comments,
          comment_count: comments.length,
        };
      }),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "movies-tv", 8, 10 * 60 * 1000);
  if (limited) return limited;

  const banned = await requireUserNotBanned();
  if (!banned.ok) return Response.json({ ok: false, error: banned.error }, { status: banned.status });

  const body = (await request.json().catch(() => null)) as {
    title?: string;
    kind?: string;
    genre?: string;
    authorName?: string;
    note?: string;
    link?: string;
  } | null;
  if (!body) return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });

  const title = String(body.title ?? "").trim();
  const kind = String(body.kind ?? "").trim();
  const genre = String(body.genre ?? "").trim();
  const authorName = displayHandle(body.authorName);
  const note = String(body.note ?? "").trim();
  const link = String(body.link ?? "").trim();

  if (!title) return Response.json({ ok: false, error: "Add a title." }, { status: 400 });
  if (!isMovieTvType(kind)) {
    return Response.json({ ok: false, error: "Pick Movie, TV Show, Anime, or Other." }, { status: 400 });
  }
  if (genre && !isMovieTvGenre(genre)) {
    return Response.json({ ok: false, error: "Pick a genre from the list." }, { status: 400 });
  }
  if (link && !isHttpUrl(link)) {
    return Response.json({ ok: false, error: "Links need to start with http:// or https://." }, { status: 400 });
  }

  if (!hasServiceRoleKey()) {
    return Response.json(
      { ok: false, error: "[save] SUPABASE_SERVICE_ROLE_KEY missing — cannot write movie_tv_suggestions under RLS." },
      { status: 503 },
    );
  }
  const admin = createServiceRoleClient();
  if (!admin) {
    return Response.json({ ok: false, error: "[save] Studio desk is temporarily unavailable." }, { status: 503 });
  }

  const { data, error } = await admin
    .from("movie_tv_suggestions")
    .insert({
      title,
      kind,
      genre: genre || null,
      author_name: authorName,
      note: note || null,
      link: link || null,
    })
    .select("id,created_at")
    .single();

  if (error) {
    const hint = missingTable(error.message)
      ? "Run supabase/PASTE_MOVIE_TV_AND_STORY_TIMES.sql in Supabase."
      : friendlyDbError(error);
    return Response.json({ ok: false, error: `[save] ${hint}` }, { status: 500 });
  }

  return Response.json({
    ok: true,
    id: data.id,
    message: "Suggestion is in. Vote and comment below.",
  });
}
