import { writeAuditLog } from "@/lib/audit-log";
import { hasPermission } from "@/lib/auth/permissions";
import { requireAdminSession, requireAnyPermission } from "@/lib/auth/require-admin";
import { mapFaqRow } from "@/lib/owner-cms-server";
import {
  loadPodcastCatalog,
  loadPodcastFaq,
  loadQueueSkipFee,
  podcastSettingsSchema,
  podcastTierSchema,
  settingsToRow,
  tierToRow,
} from "@/lib/podcast-server";
import { revalidateStorefront } from "@/lib/revalidate-storefront";
import { createAdminClient } from "@/lib/supabase/admin";

function fail(error: string, status = 400) {
  return Response.json({ ok: false, error }, { status });
}

export async function GET() {
  const auth = await requireAnyPermission(["pricing_view", "pricing_edit"]);
  if (!auth.ok) return fail(auth.error, auth.status);
  const admin = createAdminClient();
  if (!admin) return fail("Admin client unavailable.", 503);

  try {
    const [catalog, queueSkipFee] = await Promise.all([loadPodcastCatalog(admin), loadQueueSkipFee(admin)]);
    const canEditFaq = hasPermission(
      { email: auth.profile.email, role: auth.profile.role, permissions: auth.profile.permissions },
      "faq",
    );
    const faq = canEditFaq ? await loadPodcastFaq(admin, catalog.faqId) : null;
    return Response.json({
      ok: true,
      tiers: catalog.tiers,
      settings: catalog.settings,
      queueSkipFee,
      faq,
      canEditFaq,
    });
  } catch (err) {
    console.error("[owner:podcast]", err instanceof Error ? err.message : err);
    return fail("Could not load Podcast Editing settings.", 500);
  }
}

/** Body: { tier } | { settings } | { faq: { question, answer, is_active } } */
export async function PATCH(request: Request) {
  const auth = await requireAdminSession();
  if (!auth.ok) return fail(auth.error, auth.status);
  const body = (await request.json().catch(() => null)) as {
    tier?: unknown;
    settings?: unknown;
    faq?: { question?: unknown; answer?: unknown; is_active?: unknown };
  } | null;
  if (!body || typeof body !== "object") return fail("Invalid JSON.");

  const access = { email: auth.profile.email, role: auth.profile.role, permissions: auth.profile.permissions };
  const editsPricing = body.tier !== undefined || body.settings !== undefined;
  if (editsPricing && !hasPermission(access, "pricing_edit")) return fail("Missing permission.", 403);
  if (body.faq !== undefined && !hasPermission(access, "faq")) return fail("Missing permission.", 403);
  if ([body.tier, body.settings, body.faq].filter((part) => part !== undefined).length !== 1) {
    return fail("Send one of tier, settings, or faq.");
  }

  const admin = createAdminClient();
  if (!admin) return fail("Admin client unavailable.", 503);

  let before: Awaited<ReturnType<typeof loadPodcastCatalog>>;
  try {
    before = await loadPodcastCatalog(admin);
  } catch (err) {
    console.error("[owner:podcast]", err instanceof Error ? err.message : err);
    return fail("Could not load Podcast Editing settings.", 500);
  }

  if (body.faq !== undefined) {
    const question = String(body.faq?.question ?? "").trim();
    const answer = String(body.faq?.answer ?? "").trim();
    if (question.length < 3 || answer.length < 3) return fail("Question and answer required.");
    if (question.length > 200 || answer.length > 2000) return fail("That FAQ entry is too long.");
    const patch = { question, answer, is_active: body.faq?.is_active !== false };
    const existing = await loadPodcastFaq(admin, before.faqId);
    let result;
    if (existing) {
      result = await admin
        .from("faqs")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", existing.id)
        .select("*")
        .single();
    } else {
      const { data: last } = await admin
        .from("faqs")
        .select("sort_order")
        .order("sort_order", { ascending: false })
        .limit(1);
      result = await admin
        .from("faqs")
        .insert({ ...patch, category: "mixing-bookings", sort_order: Number(last?.[0]?.sort_order ?? -1) + 1 })
        .select("*")
        .single();
    }
    if (result.error || !result.data) return fail(result.error?.message ?? "FAQ update failed.", 500);
    const faq = mapFaqRow(result.data as Record<string, unknown>);
    if (faq.id !== before.faqId) {
      await admin.from("podcast_settings").update({ faq_id: faq.id }).eq("id", "main");
    }
    await writeAuditLog({
      actor: auth.profile,
      action: existing ? "faq.update" : "faq.create",
      targetType: "faqs",
      targetId: faq.id,
      before: existing,
      after: faq,
      request,
    });
    revalidateStorefront();
    return Response.json({ ok: true, faq });
  }

  if (body.tier !== undefined) {
    const parsed = podcastTierSchema.safeParse(body.tier);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid tier.");
    const previous = before.tiers.find((item) => item.id === parsed.data.id);
    if (!previous) return fail("Unknown podcast tier.", 404);
    const { error } = await admin.from("podcast_tiers").update(tierToRow(parsed.data)).eq("id", previous.id);
    if (error) return fail(error.message, 500);
    const tier = { ...previous, ...parsed.data };
    await writeAuditLog({
      actor: auth.profile,
      action: "podcast.tier.update",
      targetType: "podcast_tiers",
      targetId: tier.id,
      before: previous,
      after: tier,
      request,
    });
    return Response.json({ ok: true, tier });
  }

  const parsed = podcastSettingsSchema.safeParse(body.settings);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid settings.");
  const { error } = await admin.from("podcast_settings").update(settingsToRow(parsed.data)).eq("id", "main");
  if (error) return fail(error.message, 500);
  await writeAuditLog({
    actor: auth.profile,
    action: "podcast.settings.update",
    targetType: "podcast_settings",
    targetId: "main",
    before: before.settings,
    after: parsed.data,
    request,
  });
  return Response.json({ ok: true, settings: parsed.data });
}
