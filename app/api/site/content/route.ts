import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";
import {
  ensureCmsSeeded,
  loadFaqs,
  loadPackages,
  loadSections,
  loadSettings,
} from "@/lib/owner-cms-server";
import { publicSiteSettings, toMixPackage } from "@/lib/site-cms";

export async function GET() {
  const client = createAdminClient() ?? (await createClientOrNull());
  if (!client) {
    const { packagesFromStatic, DEFAULT_FAQS, DEFAULT_SITE_SECTIONS, DEFAULT_SITE_SETTINGS } = await import(
      "@/lib/site-cms"
    );
    return Response.json({
      ok: true,
      packages: packagesFromStatic().filter((pkg) => pkg.is_active).map(toMixPackage),
      popularIds: packagesFromStatic().filter((pkg) => pkg.is_popular).map((pkg) => pkg.id),
      faqs: DEFAULT_FAQS.map((faq, index) => ({
        id: `fallback-${index}`,
        question: faq.question,
        answer: faq.answer,
        category: faq.category,
      })),
      sections: DEFAULT_SITE_SECTIONS,
      settings: DEFAULT_SITE_SETTINGS,
    });
  }

  try {
    const admin = createAdminClient();
    if (admin) await ensureCmsSeeded(admin);
  } catch (err) {
    console.info("[site:content] seed skipped", err instanceof Error ? err.message : err);
  }

  try {
    const [packages, faqs, sections, settings] = await Promise.all([
      loadPackages(client, true),
      loadFaqs(client, true),
      loadSections(client),
      loadSettings(client),
    ]);
    return Response.json({
      ok: true,
      packages: packages.map(toMixPackage),
      popularIds: packages.filter((pkg) => pkg.is_popular).map((pkg) => pkg.id),
      faqs: faqs.map((faq) => ({
        id: faq.id,
        question: faq.question,
        answer: faq.answer,
        category: faq.category,
      })),
      sections,
      settings: publicSiteSettings(settings),
    });
  } catch (err) {
    console.error("[site:content]", err instanceof Error ? err.message : err);
    const { packagesFromStatic, DEFAULT_FAQS, DEFAULT_SITE_SECTIONS, DEFAULT_SITE_SETTINGS } = await import(
      "@/lib/site-cms"
    );
    return Response.json({
      ok: true,
      packages: packagesFromStatic().map(toMixPackage),
      popularIds: ["clip-6", "clip-20", "remote-drop"],
      faqs: DEFAULT_FAQS.map((faq, index) => ({
        id: `fallback-${index}`,
        question: faq.question,
        answer: faq.answer,
        category: faq.category,
      })),
      sections: DEFAULT_SITE_SECTIONS,
      settings: DEFAULT_SITE_SETTINGS,
    });
  }
}
