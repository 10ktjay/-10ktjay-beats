import { writeAuditLog } from "@/lib/audit-log";
import { hasPermission, isOwnerAccount } from "@/lib/auth/permissions";
import { requireAnyPermission } from "@/lib/auth/require-admin";
import {
  defaultMasterSale,
  DEFAULT_SITE_SETTINGS,
  mergeSettings,
  type SiteSettings,
} from "@/lib/site-cms";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidateStorefront } from "@/lib/revalidate-storefront";

const PRICE_KEYS = [
  "license_basic",
  "license_premium",
  "license_exclusive",
  "mastering_addon",
  "multi_beat_discount_pct",
  "master_sale",
] as const satisfies readonly (keyof SiteSettings)[];

const HOME_KEYS = [
  "hero_headline",
  "hero_subheadline",
  "hero_cta",
  "newsletter_title",
  "newsletter_body",
] as const satisfies readonly (keyof SiteSettings)[];

const LEGAL_KEYS = [
  "legal_entity",
  "legal_dba",
  "notify_email",
  "reply_email",
  "terms_consent_copy",
] as const satisfies readonly (keyof SiteSettings)[];

export async function PATCH(request: Request) {
  const auth = await requireAnyPermission(["pricing_edit", "homepage", "legal_email", "promos_orders"]);
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const access = {
    role: auth.profile.role,
    permissions: auth.profile.permissions,
  };
  const owner = isOwnerAccount(access);
  const canPrice = owner || hasPermission(access, "pricing_edit");
  const canHome = owner || hasPermission(access, "homepage");
  const canLegal = owner || hasPermission(access, "legal_email");
  const canTip = owner || hasPermission(access, "promos_orders") || hasPermission(access, "homepage");

  const body = (await request.json().catch(() => null)) as { settings?: unknown; reset?: boolean } | null;
  if (body?.reset) {
    if (!canPrice) {
      return Response.json({ ok: false, error: "Pricing edit permission is required to reset settings." }, { status: 403 });
    }
    const resetSettings = { ...DEFAULT_SITE_SETTINGS, master_sale: defaultMasterSale() };
    const { error } = await admin
      .from("site_settings")
      .upsert({ id: "main", settings: resetSettings, updated_at: new Date().toISOString() });
    if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    revalidateStorefront();
    return Response.json({ ok: true, settings: resetSettings });
  }

  const incoming = mergeSettings(body?.settings);
  const { data: currentRow, error: loadError } = await admin
    .from("site_settings")
    .select("settings")
    .eq("id", "main")
    .maybeSingle();
  if (loadError) return Response.json({ ok: false, error: loadError.message }, { status: 500 });

  const next: SiteSettings = mergeSettings(currentRow?.settings);
  if (canPrice) {
    for (const key of PRICE_KEYS) {
      next[key] = incoming[key] as never;
    }
  }
  if (canHome) {
    for (const key of HOME_KEYS) {
      next[key] = incoming[key] as never;
    }
  }
  if (canLegal) {
    for (const key of LEGAL_KEYS) {
      next[key] = incoming[key] as never;
    }
  }
  if (canTip) {
    next.tip_jar = incoming.tip_jar;
  }

  const { error } = await admin
    .from("site_settings")
    .upsert({ id: "main", settings: next, updated_at: new Date().toISOString() });
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  if (canPrice) {
    await writeAuditLog({
      actor: auth.profile,
      action: "pricing.update",
      targetType: "site_settings",
      targetId: "main",
      after: {
        license_basic: next.license_basic,
        license_premium: next.license_premium,
        license_exclusive: next.license_exclusive,
        master_sale: next.master_sale,
      },
      request,
    });
  }
  revalidateStorefront();
  return Response.json({ ok: true, settings: next });
}
