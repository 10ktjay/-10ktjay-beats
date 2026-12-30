import type { SupabaseClient } from "@supabase/supabase-js";
import { writeAuditLog } from "@/lib/audit-log";
import { presentBundlePackage } from "@/lib/merch";
import { ensureMissingCatalogPackages, loadPackages } from "@/lib/owner-cms-server";
import { isPodcastPackageId, podcastGroup, podcastRevisionsLabel, podcastTurnaroundLabel } from "@/lib/podcast";
import { loadPodcastCatalog, podcastTierSchema, tierToRow } from "@/lib/podcast-server";
import { revalidateStorefront } from "@/lib/revalidate-storefront";
import { defaultRevisionsLabel, serviceTurnaround } from "@/lib/studio/config";
import { readBody, text, withAdmin } from "@/lib/studio/route";
import { fail, loadOverrides, ok } from "@/lib/studio/server-config";
import type { AdminService } from "@/lib/studio/types";

async function loadServices(admin: SupabaseClient): Promise<AdminService[]> {
  const [packages, podcast, overrides] = await Promise.all([loadPackages(admin, false), loadPodcastCatalog(admin), loadOverrides(admin)]);
  const common = (id: string) => {
    const o = overrides.get(id);
    return { promoBadge: o?.promoBadge ?? "", turnaroundLabel: o?.turnaroundLabel ?? "", revisionsLabel: o?.revisionsLabel ?? "" };
  };
  return [
    ...packages.map((row): AdminService => {
      const shown = presentBundlePackage(row);
      return {
        id: row.id,
        kind: "package",
        group: row.category === "mix" ? "Mixing & mastering" : row.category === "video" ? "Video & clips" : "Bundles",
        title: shown.name,
        description: shown.summary,
        price: row.price,
        salePrice: row.salePrice ?? null,
        saveBadge: overrides.get(row.id)?.saveBadge ?? null,
        popular: row.is_popular,
        days: row.days,
        daysMax: row.daysMax ?? null,
        turnaroundDefault: serviceTurnaround(row),
        revisionsDefault: defaultRevisionsLabel(row),
        rush: row.rush,
        visible: row.is_active,
        ...common(row.id),
      };
    }),
    ...podcast.tiers.map((tier): AdminService => ({
      id: tier.id,
      kind: "podcast",
      group: `Podcast · ${podcastGroup(tier.group).shortLabel}`,
      title: tier.title,
      description: tier.description,
      price: tier.price,
      salePrice: overrides.get(tier.id)?.salePrice ?? null,
      saveBadge: tier.savingsMode === "custom" ? tier.savingsCustom : tier.savingsMode === "off" && overrides.get(tier.id)?.saveBadge === 0 ? 0 : null,
      popular: tier.popular,
      days: tier.days,
      daysMax: tier.daysMax,
      turnaroundDefault: podcastTurnaroundLabel(tier),
      revisionsDefault: podcastRevisionsLabel(tier.revisions),
      rush: tier.rushEnabled ? tier.rush : 0,
      visible: tier.active,
      ...common(tier.id),
    })),
  ];
}

const num = (value: unknown) => (value === null || value === undefined || value === "" ? null : Math.round(Number(value) * 100) / 100);
const bad = (value: number | null, min: number, max: number) => value != null && !(Number.isFinite(value) && value >= min && value <= max);

export async function GET() {
  return withAdmin(["pricing_view", "pricing_edit"], async ({ admin }) => ok({ services: await loadServices(admin) }));
}

export async function PATCH(request: Request) {
  return withAdmin("pricing_edit", async ({ admin, profile }) => {
    const body = await readBody(request);
    const id = text(body.id, 80);
    await ensureMissingCatalogPackages(admin);
    const before = (await loadServices(admin)).find((s) => s.id === id);
    if (!before) return fail("Service not found.", 404);

    const title = text(body.title, 120);
    const description = text(body.description, 800);
    const price = num(body.price);
    const salePrice = num(body.salePrice);
    const saveBadge = num(body.saveBadge);
    const rush = num(body.rush) ?? 0;
    const days = Math.round(Number(body.days));
    const daysMax = num(body.daysMax) == null ? null : Math.round(Number(body.daysMax));
    if (title.length < 2) return fail("Title needs at least 2 characters.");
    if (price == null || bad(price, 0, 100000)) return fail("Enter a valid price.");
    if (bad(salePrice, 0, 100000) || (salePrice != null && salePrice >= price)) return fail("Sale price must be lower than the regular price.");
    if (bad(saveBadge, 0, 100000) || bad(rush, 0, 100000)) return fail("Enter valid amounts.");
    if (!(days >= 0 && days <= 365) || (daysMax != null && !(daysMax >= days && daysMax <= 365))) return fail("Check the turnaround days.");
    const popular = body.popular === true;
    const visible = body.visible !== false;
    const now = new Date().toISOString();
    const podcast = isPodcastPackageId(id);

    if (podcast) {
      if (salePrice != null && salePrice < 1) return fail("Podcast sale price must be at least $1.");
      const tier = (await loadPodcastCatalog(admin)).tiers.find((t) => t.id === id)!;
      const savingsMode = saveBadge == null ? (tier.group === "bundle" ? "auto" : "off") : saveBadge > 0 ? "custom" : "off";
      const parsed = podcastTierSchema.safeParse({
        ...tier,
        title,
        description,
        price,
        days,
        daysMax: daysMax ?? days,
        // A tier with Rush off is shown as 0 here. Keep its stored fee so it can be switched back on.
        rush: rush > 0 || tier.rushEnabled ? rush : tier.rush,
        rushEnabled: rush > 0,
        popular,
        savingsMode,
        savingsCustom: saveBadge && saveBadge > 0 ? saveBadge : tier.savingsCustom,
        active: visible,
      });
      if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid tier.");
      const { error } = await admin.from("podcast_tiers").update(tierToRow(parsed.data)).eq("id", id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await admin
        .from("service_packages")
        .update({
          ...(title !== before.title ? { name: title } : {}),
          ...(description !== before.description.trim() ? { summary: description } : {}),
          price,
          sale_price_override: salePrice,
          days,
          days_max: daysMax,
          rush,
          is_popular: popular,
          is_active: visible,
          updated_at: now,
        })
        .eq("id", id);
      if (error) throw new Error(error.message);
    }
    const override = {
      service_id: id,
      save_badge: podcast ? (saveBadge === 0 ? 0 : null) : saveBadge,
      sale_price: podcast ? salePrice : null,
      promo_badge: text(body.promoBadge, 30) || null,
      turnaround_label: text(body.turnaroundLabel, 80) || null,
      revisions_label: text(body.revisionsLabel, 80) || null,
      updated_at: now,
    };
    const { error } = await admin.from("studio_service_overrides").upsert(override, { onConflict: "service_id" });
    if (error) throw new Error(error.message);
    const services = await loadServices(admin);
    await writeAuditLog({ actor: profile, action: "studio.service.update", targetType: "service", targetId: id, before, after: services.find((s) => s.id === id), request });
    revalidateStorefront();
    return ok({ services });
  });
}
