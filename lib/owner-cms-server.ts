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
  }

  const { data: settingsRow } = await admin.from("site_settings").select("id,settings").eq("id", "main").maybeSingle();
  if (!settingsRow) {
    await admin.from("site_settings").upsert({ id: "main", settings: DEFAULT_SITE_SETTINGS });
  } else if (!settingsRow.settings || Object.keys(settingsRow.settings as object).length === 0) {
    await admin.from("site_settings").update({ settings: DEFAULT_SITE_SETTINGS }).eq("id", "main");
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

export async function loadPackages(admin: SupabaseClient, activeOnly = false): Promise<ServicePackageRow[]> {
  let query = admin.from("service_packages").select("*").order("sort_order", { ascending: true });
  if (activeOnly) query = query.eq("is_active", true);
  const { data, error } = await query;
  if (error || !data?.length) {
    return packagesFromStatic().filter((pkg) => (activeOnly ? pkg.is_active : true));
  }
  return data.map((row) => mapPackageRow(row as Record<string, unknown>));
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

/** Insert recommended FAQs without deleting existing rows. */
export async function insertRecommendedFaqs(
  admin: SupabaseClient,
  options?: { onlyIfEmpty?: boolean },
): Promise<{ inserted: FaqRow[]; skipped: boolean; reason?: string }> {
  const { count } = await admin.from("faqs").select("id", { count: "exact", head: true });
  const existing = count ?? 0;
  if (options?.onlyIfEmpty && existing > 0) {
    return { inserted: [], skipped: true, reason: "FAQs already exist." };
  }

  const { data: maxRow } = await admin
    .from("faqs")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const startOrder = existing > 0 ? Number(maxRow?.sort_order ?? existing - 1) + 1 : 0;
  const rows = recommendedFaqInsertRows(startOrder);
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
  return {
    inserted: (data ?? []).map((row) => mapFaqRow(row as Record<string, unknown>)),
    skipped: false,
  };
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
