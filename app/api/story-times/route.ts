import { connection } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { displayHandle, isUniversalCategory, normalizeUniversalCategory } from "@/lib/community-options";
import { isHttpUrl } from "@/lib/format";
import { friendlyDbError } from "@/lib/media-upload";
import { createAdminClient, createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";

function missingTable(message: string) {
  const lower = message.toLowerCase();
  return lower.includes("story_times") || lower.includes("schema cache") || lower.includes("does not exist");
}

export async function GET() {
  await connection();
  const client = createServiceRoleClient() ?? createAdminClient();
  if (!client) {
    return Response.json({ ok: false, error: "Database client unavailable.", topics: [] }, { status: 503 });
  }

  const { data, error } = await client
    .from("story_times")
    .select("id,author_name,category,topic,context,link,created_at")
    .order("created_at", { ascending: false })
    .limit(40);

  if (error) {
    const hint = missingTable(error.message)
      ? "Run supabase/PASTE_MOVIE_TV_AND_STORY_TIMES.sql in Supabase."
      : error.message;
    return Response.json(
      { ok: false, error: hint, topics: [] },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  return Response.json({ ok: true, topics: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "story-times", 8, 10 * 60 * 1000);
  if (limited) return limited;

  const banned = await requireUserNotBanned();
  if (!banned.ok) return Response.json({ ok: false, error: banned.error }, { status: banned.status });

  const body = (await request.json().catch(() => null)) as {
    authorName?: string;
    category?: string;
    topic?: string;
    context?: string;
    link?: string;
  } | null;
  if (!body) return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });

  const authorName = displayHandle(body.authorName);
  const categoryRaw = String(body.category ?? "").trim();
  const topic = String(body.topic ?? "").trim();
  const context = String(body.context ?? "").trim();
  const link = String(body.link ?? "").trim();

  if (!topic) return Response.json({ ok: false, error: "Add a topic or prompt." }, { status: 400 });
  if (categoryRaw && !isUniversalCategory(categoryRaw)) {
    return Response.json({ ok: false, error: "Pick a category from the list." }, { status: 400 });
  }
  if (link && !isHttpUrl(link)) {
    return Response.json({ ok: false, error: "Links need to start with http:// or https://." }, { status: 400 });
  }

  if (!hasServiceRoleKey()) {
    return Response.json(
      { ok: false, error: "[save] SUPABASE_SERVICE_ROLE_KEY missing — cannot write story_times under RLS." },
      { status: 503 },
    );
  }
  const admin = createServiceRoleClient();
  if (!admin) {
    return Response.json({ ok: false, error: "[save] Studio desk is temporarily unavailable." }, { status: 503 });
  }

  const userId = "userId" in banned ? banned.userId : null;
  const { data, error } = await admin
    .from("story_times")
    .insert({
      user_id: userId,
      author_name: authorName,
      category: normalizeUniversalCategory(categoryRaw),
      topic,
      context: context || null,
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
    message: "Story-Time topic submitted.",
  });
}
