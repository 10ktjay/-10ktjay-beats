import { requireMasterOwnerSession } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ ok: false, error: "Invalid JSON." }, { status: 400 });

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.question === "string") patch.question = body.question.trim();
  if (typeof body.answer === "string") patch.answer = body.answer.trim();
  if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
  if (body.sort_order != null) patch.sort_order = Number(body.sort_order);

  const { data, error } = await admin.from("faqs").update(patch).eq("id", id).select("*").single();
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

export async function DELETE(_request: Request, context: Ctx) {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { error } = await admin.from("faqs").delete().eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
