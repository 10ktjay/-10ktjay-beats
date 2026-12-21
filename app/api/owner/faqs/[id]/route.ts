import { writeAuditLog } from "@/lib/audit-log";
import { requireAdminSession } from "@/lib/auth/require-admin";
import { mapFaqRow } from "@/lib/owner-cms-server";
import { revalidateStorefront } from "@/lib/revalidate-storefront";
import { isFaqCategoryId, normalizeFaqCategory } from "@/lib/site-cms";
import { createAdminClient } from "@/lib/supabase/admin";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  const auth = await requireAdminSession("faq");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ ok: false, error: "Invalid JSON." }, { status: 400 });

  const { data: beforeRow } = await admin.from("faqs").select("*").eq("id", id).maybeSingle();

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.question === "string") patch.question = body.question.trim();
  if (typeof body.answer === "string") patch.answer = body.answer.trim();
  if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
  if (body.sort_order != null) patch.sort_order = Number(body.sort_order);
  if (body.category !== undefined) {
    if (!isFaqCategoryId(body.category)) {
      return Response.json({ ok: false, error: "Invalid FAQ category." }, { status: 400 });
    }
    patch.category = normalizeFaqCategory(body.category);
  }

  const { data, error } = await admin.from("faqs").update(patch).eq("id", id).select("*").single();
  if (error) {
    if (patch.category != null && /category/i.test(error.message)) {
      return Response.json(
        {
          ok: false,
          error: "Paste PASTE_FAQS_CATEGORY.sql in Supabase before assigning FAQ categories.",
        },
        { status: 503 },
      );
    }
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
  const faq = mapFaqRow(data as Record<string, unknown>);
  await writeAuditLog({
    actor: auth.profile,
    action: typeof body.is_active === "boolean"
      ? body.is_active
        ? "faq.publish"
        : "faq.hide"
      : "faq.update",
    targetType: "faqs",
    targetId: id,
    before: beforeRow ? mapFaqRow(beforeRow as Record<string, unknown>) : null,
    after: faq,
    request,
  });
  revalidateStorefront();
  return Response.json({ ok: true, faq });
}

export async function DELETE(_request: Request, context: Ctx) {
  const auth = await requireAdminSession("faq");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { data: beforeRow } = await admin.from("faqs").select("*").eq("id", id).maybeSingle();
  const { error } = await admin.from("faqs").delete().eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  await writeAuditLog({
    actor: auth.profile,
    action: "faq.delete",
    targetType: "faqs",
    targetId: id,
    before: beforeRow ? mapFaqRow(beforeRow as Record<string, unknown>) : null,
    request: _request,
  });
  revalidateStorefront();
  return Response.json({ ok: true });
}
