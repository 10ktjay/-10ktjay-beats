import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

const TOPICS = ["Mixing", "Beats", "Industry", "General"] as const;

export async function GET() {
  const client = (await createClientOrNull()) ?? createAdminClient();
  if (!client) return Response.json({ ok: true, questions: [] });

  const { data, error } = await client
    .from("qa_questions")
    .select("id,author_name,topic,question,answer,status,created_at,answered_at")
    .eq("status", "answered")
    .order("answered_at", { ascending: false })
    .limit(50);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, questions: data ?? [] });
}

export async function POST(request: Request) {
  const banned = await requireUserNotBanned();
  if (!banned.ok) return Response.json({ ok: false, error: banned.error }, { status: banned.status });

  const body = (await request.json().catch(() => null)) as {
    authorName?: string;
    topic?: string;
    question?: string;
  } | null;

  const question = body?.question?.trim() ?? "";
  const topic = TOPICS.includes(body?.topic as (typeof TOPICS)[number])
    ? (body?.topic as string)
    : "General";
  const authorName = body?.authorName?.trim() || null;

  if (question.length < 8) {
    return Response.json({ ok: false, error: "Question needs at least 8 characters." }, { status: 400 });
  }

  const admin = createAdminClient();
  const client = admin ?? (await createClientOrNull());
  if (!client) return Response.json({ ok: false, error: "Database unavailable." }, { status: 503 });

  const { data, error } = await client
    .from("qa_questions")
    .insert({
      user_id: "userId" in banned ? banned.userId : null,
      author_name: authorName,
      topic,
      question,
      status: "pending",
    })
    .select("id")
    .single();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, id: data.id, message: "Question submitted for review." });
}
