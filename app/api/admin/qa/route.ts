import { requireAdminSession } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const auth = await requireAdminSession("moderation_users");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { data, error } = await admin
    .from("qa_questions")
    .select("id,author_name,topic,question,answer,status,created_at,answered_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, questions: data ?? [] });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminSession("moderation_users");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    answer?: string;
    status?: "pending" | "answered" | "hidden";
  } | null;

  const id = body?.id?.trim();
  if (!id) return Response.json({ ok: false, error: "id required." }, { status: 400 });

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const patch: Record<string, unknown> = {};
  if (body?.status) patch.status = body.status;
  if (typeof body?.answer === "string") {
    patch.answer = body.answer.trim();
    if (body.answer.trim() && body.status !== "hidden") {
      patch.status = body.status ?? "answered";
      patch.answered_at = new Date().toISOString();
    }
  }

  const { error } = await admin.from("qa_questions").update(patch).eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await requireAdminSession("moderation_users");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const id = new URL(request.url).searchParams.get("id")?.trim();
  if (!id) return Response.json({ ok: false, error: "id required." }, { status: 400 });

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { error } = await admin.from("qa_questions").delete().eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
