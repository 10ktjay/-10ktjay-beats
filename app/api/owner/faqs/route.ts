import { requireMasterOwnerSession } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const question = String(body?.question ?? "").trim();
  const answer = String(body?.answer ?? "").trim();
  if (question.length < 3 || answer.length < 3) {
    return Response.json({ ok: false, error: "Question and answer required." }, { status: 400 });
  }

  const { count } = await admin.from("faqs").select("id", { count: "exact", head: true });
  const { data, error } = await admin
    .from("faqs")
    .insert({
      question,
      answer,
      is_active: body?.is_active !== false,
      sort_order: Number(body?.sort_order ?? count ?? 0),
    })
    .select("*")
    .single();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({
    ok: true,
    faq: {
      id: String(data.id),
      question: String(data.question),
      answer: String(data.answer),
      is_active: data.is_active !== false,
      sort_order: Number(data.sort_order ?? 0),
    },
  });
}
