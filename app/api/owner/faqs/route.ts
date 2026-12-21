import { writeAuditLog } from "@/lib/audit-log";
import { requireAdminSession } from "@/lib/auth/require-admin";
import { insertRecommendedFaqs, mapFaqRow, replaceRecommendedFaqs } from "@/lib/owner-cms-server";
import { revalidateStorefront } from "@/lib/revalidate-storefront";
import { isFaqCategoryId, normalizeFaqCategory } from "@/lib/site-cms";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const auth = await requireAdminSession("faq");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;

  if (body?.replaceRecommended === true || body?.action === "replace-recommended") {
    try {
      const result = await replaceRecommendedFaqs(admin);
      await writeAuditLog({
        actor: auth.profile,
        action: "faq.replace_recommended",
        targetType: "faqs",
        after: { deleted: result.deleted, inserted: result.inserted.length },
        request,
      });
      revalidateStorefront();
      return Response.json({
        ok: true,
        mode: "replace",
        deleted: result.deleted,
        inserted: result.inserted,
        count: result.inserted.length,
        faqs: result.inserted,
      });
    } catch (err) {
      return Response.json(
        { ok: false, error: err instanceof Error ? err.message : "FAQ replace failed." },
        { status: 500 },
      );
    }
  }

  if (body?.seedRecommended === true || body?.action === "seed-recommended") {
    try {
      const result = await insertRecommendedFaqs(admin, { onlyIfEmpty: false });
      await writeAuditLog({
        actor: auth.profile,
        action: "faq.seed_recommended",
        targetType: "faqs",
        after: {
          inserted: result.inserted.length,
          updated: result.updated.length,
        },
        request,
      });
      revalidateStorefront();
      return Response.json({
        ok: true,
        mode: "upsert",
        inserted: result.inserted,
        updated: result.updated,
        count: result.inserted.length + result.updated.length,
      });
    } catch (err) {
      return Response.json(
        { ok: false, error: err instanceof Error ? err.message : "FAQ seed failed." },
        { status: 500 },
      );
    }
  }

  const question = String(body?.question ?? "").trim();
  const answer = String(body?.answer ?? "").trim();
  if (question.length < 3 || answer.length < 3) {
    return Response.json({ ok: false, error: "Question and answer required." }, { status: 400 });
  }

  const categoryRaw = body?.category;
  if (categoryRaw != null && !isFaqCategoryId(categoryRaw)) {
    return Response.json({ ok: false, error: "Invalid FAQ category." }, { status: 400 });
  }

  const { count } = await admin.from("faqs").select("id", { count: "exact", head: true });
  const row = {
    question,
    answer,
    category: normalizeFaqCategory(categoryRaw),
    is_active: body?.is_active !== false,
    sort_order: Number(body?.sort_order ?? count ?? 0),
  };
  let { data, error } = await admin.from("faqs").insert(row).select("*").single();
  if (error && /category/i.test(error.message)) {
    const legacy = {
      question: row.question,
      answer: row.answer,
      is_active: row.is_active,
      sort_order: row.sort_order,
    };
    ({ data, error } = await admin.from("faqs").insert(legacy).select("*").single());
  }

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  const faq = mapFaqRow(data as Record<string, unknown>);
  await writeAuditLog({
    actor: auth.profile,
    action: "faq.create",
    targetType: "faqs",
    targetId: faq.id,
    after: faq,
    request,
  });
  revalidateStorefront();
  return Response.json({ ok: true, faq });
}
