import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_FAQS,
  DEFAULT_SITE_SECTIONS,
  DEFAULT_SITE_SETTINGS,
  mapPackageRow,
  mergeSettings,
  normalizeFaqCategory,
  packagesFromStatic,
  type FaqRow,
  type PromoRow,
  type ServicePackageRow,
  type SiteSection,
  type SiteSettings,
} from "@/lib/site-cms";

export async function ensureCmsSeeded(admin: SupabaseClient) {
  const { count: pkgCount } = await admin
    .from("service_packages")
    .select("id", { count: "exact", head: true });
  if (!pkgCount) {
    const rows = packagesFromStatic().map((pkg) => ({
      id: pkg.id,
      category: pkg.category,
      name: pkg.name,
      summary: pkg.summary,
      includes: pkg.includes,
      price: pkg.price,
      days: pkg.days,
      days_max: pkg.daysMax ?? null,
      rush: pkg.rush,
      is_popular: pkg.is_popular,
      is_active: true,
      sort_order: pkg.sort_order,
    }));
    await admin.from("service_packages").upsert(rows, { onConflict: "id" });
  } else {
    await ensureMissingCatalogPackages(admin);
  }

  const { data: settingsRow } = await admin.from("site_settings").select("id,settings").eq("id", "main").maybeSingle();
  if (!settingsRow) {
    await admin.from("site_settings").upsert({ id: "main", settings: DEFAULT_SITE_SETTINGS });
  } else if (!settingsRow.settings || Object.keys(settingsRow.settings as object).length === 0) {
    await admin.from("site_settings").update({ settings: DEFAULT_SITE_SETTINGS }).eq("id", "main");
  } else {
    const current = (settingsRow.settings ?? {}) as Record<string, unknown>;
    const title = typeof current.newsletter_title === "string" ? current.newsletter_title : "";
    const body = typeof current.newsletter_body === "string" ? current.newsletter_body : "";
    const legacyTitles = new Set(["Don't miss a drop"]);
    const legacyBodies = new Set([
      "Get beat-drop alerts and early booking windows — no spam, just signal.",
      "Get beat-drop alerts and early booking windows—no spam, just signal.",
      "Get beat-drop alerts, VIP vault peeks, and early booking windows — no spam, just signal.",
      "Get beat-drop alerts, VIP vault peeks, and early booking windows—no spam, just signal.",
    ]);
    if (legacyTitles.has(title) || legacyBodies.has(body)) {
      await admin
        .from("site_settings")
        .update({
          settings: {
            ...current,
            newsletter_title: legacyTitles.has(title) ? DEFAULT_SITE_SETTINGS.newsletter_title : title || DEFAULT_SITE_SETTINGS.newsletter_title,
            newsletter_body: legacyBodies.has(body) ? DEFAULT_SITE_SETTINGS.newsletter_body : body || DEFAULT_SITE_SETTINGS.newsletter_body,
          },
        })
        .eq("id", "main");
    }
  }

  const { count: sectionCount } = await admin
    .from("site_sections")
    .select("id", { count: "exact", head: true });
  if (!sectionCount) {
    await admin.from("site_sections").upsert(
      DEFAULT_SITE_SECTIONS.map((section) => ({
        id: section.id,
        label: section.label,
        is_visible: section.is_visible,
        sort_order: section.sort_order,
      })),
      { onConflict: "id" },
    );
  } else {
    // Visible FAQ section label: rename legacy "Questions" copy without touching routes/ids.
    await admin
      .from("site_sections")
      .update({ label: "FAQ" })
      .eq("id", "faq")
      .in("label", ["Questions", "Questions / FAQ"]);
  }

  const { count: faqCount } = await admin.from("faqs").select("id", { count: "exact", head: true });
  if (!faqCount) {
    await admin.from("faqs").insert(recommendedFaqInsertRows());
  }

  const { count: promoCount } = await admin.from("promo_codes").select("id", { count: "exact", head: true });
  if (!promoCount) {
    await admin.from("promo_codes").insert([
      { code: "SAVE20", label: "20% off", percent_off: 20, amount_off: null, is_active: true },
      { code: "LEASE20", label: "20% off leases", percent_off: 20, amount_off: null, is_active: true },
    ]);
  }
}

const MIX_MASTER_ENSURE_IDS = new Set([
  "full-mix",
  "stereo-3",
  "stereo-5",
  "vocal-3",
  "vocal-5",
  "full-mix-3",
  "full-mix-5",
  "stem-3",
  "stem-5",
]);

function catalogPackageRow(pkg: ReturnType<typeof packagesFromStatic>[number]) {
  return {
    id: pkg.id,
    category: pkg.category,
    name: pkg.name,
    summary: pkg.summary,
    includes: pkg.includes,
    price: pkg.price,
    days: pkg.days,
    days_max: pkg.daysMax ?? null,
    rush: pkg.rush,
    is_popular: pkg.is_popular,
    is_active: true,
    sort_order: pkg.sort_order,
  };
}

/** Insert Full Mix Only and mix bundle rows when they are missing. Never overwrite existing prices. */
export async function ensureMissingCatalogPackages(admin: SupabaseClient) {
  const { data, error } = await admin.from("service_packages").select("id");
  if (error) return;
  const have = new Set((data ?? []).map((row) => String((row as { id: string }).id)));
  const missing = packagesFromStatic()
    .filter((pkg) => MIX_MASTER_ENSURE_IDS.has(pkg.id) && !have.has(pkg.id))
    .map(catalogPackageRow);
  if (!missing.length) return;
  await admin.from("service_packages").upsert(missing, { onConflict: "id", ignoreDuplicates: true });
}

export async function loadPackages(admin: SupabaseClient, activeOnly = false): Promise<ServicePackageRow[]> {
  const { data, error } = await admin.from("service_packages").select("*").order("sort_order", { ascending: true });
  if (error || !data?.length) {
    return packagesFromStatic().filter((pkg) => (activeOnly ? pkg.is_active : true));
  }
  const all = data.map((row) => mapPackageRow(row as Record<string, unknown>));
  // Hidden rows count as present so they are not restored from the static catalog.
  const have = new Set(all.map((row) => row.id));
  const rows = activeOnly ? all.filter((row) => row.is_active) : all;
  const missing = packagesFromStatic().filter(
    (pkg) => MIX_MASTER_ENSURE_IDS.has(pkg.id) && !have.has(pkg.id) && (!activeOnly || pkg.is_active),
  );
  return [...rows, ...missing];
}

export async function loadSettings(admin: SupabaseClient): Promise<SiteSettings> {
  const { data } = await admin.from("site_settings").select("settings").eq("id", "main").maybeSingle();
  return mergeSettings(data?.settings ?? DEFAULT_SITE_SETTINGS);
}

export async function loadSections(admin: SupabaseClient): Promise<SiteSection[]> {
  const { data, error } = await admin.from("site_sections").select("*").order("sort_order", { ascending: true });
  if (error || !data?.length) return DEFAULT_SITE_SECTIONS;
  return data.map((row) => ({
    id: String(row.id),
    label: String(row.label),
    is_visible: row.is_visible !== false,
    sort_order: Number(row.sort_order ?? 0),
  }));
}

export function recommendedFaqInsertRows(startOrder = 0) {
  return DEFAULT_FAQS.map((faq, index) => ({
    question: faq.question,
    answer: faq.answer,
    category: faq.category,
    is_active: true,
    sort_order: startOrder + index,
  }));
}

export function mapFaqRow(row: Record<string, unknown>): FaqRow {
  return {
    id: String(row.id),
    question: String(row.question ?? ""),
    answer: String(row.answer ?? ""),
    category: normalizeFaqCategory(row.category),
    is_active: row.is_active !== false,
    sort_order: Number(row.sort_order ?? 0),
  };
}

function faqQuestionKey(question: string) {
  return question.trim().toLowerCase();
}

async function insertFaqRows(
  admin: SupabaseClient,
  rows: ReturnType<typeof recommendedFaqInsertRows>,
): Promise<FaqRow[]> {
  let { data, error } = await admin.from("faqs").insert(rows).select("*");
  if (error && /category/i.test(error.message)) {
    // Column not pasted yet — insert without category so seed still works.
    const legacy = rows.map((row) => ({
      question: row.question,
      answer: row.answer,
      is_active: row.is_active,
      sort_order: row.sort_order,
    }));
    ({ data, error } = await admin.from("faqs").insert(legacy).select("*"));
  }
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapFaqRow(row as Record<string, unknown>));
}

/**
 * Upsert the recommended FAQs by question text.
 * Matching rows get answer/category/sort_order refreshed; missing ones append.
 * Custom questions that are not in the recommended set are left untouched.
 */
export async function insertRecommendedFaqs(
  admin: SupabaseClient,
  options?: { onlyIfEmpty?: boolean },
): Promise<{
  inserted: FaqRow[];
  updated: FaqRow[];
  skipped: boolean;
  reason?: string;
}> {
  const { data: existingRows, error: loadError } = await admin
    .from("faqs")
    .select("*")
    .order("sort_order", { ascending: true });
  if (loadError) throw new Error(loadError.message);

  const existing = (existingRows ?? []).map((row) => mapFaqRow(row as Record<string, unknown>));
  if (options?.onlyIfEmpty && existing.length > 0) {
    return { inserted: [], updated: [], skipped: true, reason: "FAQs already exist." };
  }

  const byQuestion = new Map(existing.map((row) => [faqQuestionKey(row.question), row]));
  const maxOrder = existing.reduce((max, row) => Math.max(max, row.sort_order), -1);
  let nextOrder = maxOrder + 1;

  const toInsert: ReturnType<typeof recommendedFaqInsertRows> = [];
  const updated: FaqRow[] = [];

  for (const faq of DEFAULT_FAQS) {
    const match = byQuestion.get(faqQuestionKey(faq.question));
    if (match) {
      const patch = {
        question: faq.question,
        answer: faq.answer,
        category: faq.category,
        is_active: true,
        sort_order: faq.sort_order,
      };
      let { data, error } = await admin.from("faqs").update(patch).eq("id", match.id).select("*").single();
      if (error && /category/i.test(error.message)) {
        const legacy = {
          question: patch.question,
          answer: patch.answer,
          is_active: patch.is_active,
          sort_order: patch.sort_order,
        };
        ({ data, error } = await admin.from("faqs").update(legacy).eq("id", match.id).select("*").single());
      }
      if (error) throw new Error(error.message);
      if (data) updated.push(mapFaqRow(data as Record<string, unknown>));
      continue;
    }

    toInsert.push({
      question: faq.question,
      answer: faq.answer,
      category: faq.category,
      is_active: true,
      sort_order: existing.length === 0 ? faq.sort_order : nextOrder++,
    });
  }

  const inserted = toInsert.length ? await insertFaqRows(admin, toInsert) : [];
  return { inserted, updated, skipped: false };
}

/** Delete every FAQ row and insert the recommended FAQs (clean storefront set). */
export async function replaceRecommendedFaqs(admin: SupabaseClient): Promise<{
  deleted: number;
  inserted: FaqRow[];
}> {
  const { data: before, error: beforeError } = await admin.from("faqs").select("id");
  if (beforeError) throw new Error(beforeError.message);
  const ids = (before ?? []).map((row) => String((row as { id: string }).id));
  const deleted = ids.length;

  if (deleted > 0) {
    const { error: deleteError } = await admin.from("faqs").delete().in("id", ids);
    if (deleteError) throw new Error(deleteError.message);
  }

  const inserted = await insertFaqRows(admin, recommendedFaqInsertRows());
  return { deleted, inserted };
}

export async function loadFaqs(admin: SupabaseClient, activeOnly = false): Promise<FaqRow[]> {
  let query = admin.from("faqs").select("*").order("sort_order", { ascending: true });
  if (activeOnly) query = query.eq("is_active", true);
  const { data, error } = await query;
  if (error || !data?.length) {
    return DEFAULT_FAQS.map((faq, index) => ({
      id: `fallback-${index}`,
      question: faq.question,
      answer: faq.answer,
      category: faq.category,
      is_active: true,
      sort_order: faq.sort_order,
    }));
  }
  return data.map((row) => mapFaqRow(row as Record<string, unknown>));
}

export async function loadPromos(admin: SupabaseClient): Promise<PromoRow[]> {
  const { data, error } = await admin.from("promo_codes").select("*").order("created_at", { ascending: false });
  if (error || !data) return [];
  const { mapStudioPromoRow } = await import("@/lib/studio-promo");
  return data.map((row) => {
    const mapped = mapStudioPromoRow(row as Record<string, unknown>);
    return {
      id: mapped.id,
      code: mapped.code,
      label: mapped.label,
      percent_off: mapped.percent_off,
      amount_off: mapped.amount_off,
      discount_type: mapped.discount_type,
      custom_price: mapped.custom_price,
      applies_to: mapped.applies_to,
      expires_at: mapped.expires_at,
      max_uses: mapped.max_uses,
      uses_count: mapped.uses_count,
      is_active: mapped.is_active,
    };
  });
}
