import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_AGREEMENT, sanitizeAgreementBody, type ServiceAgreement } from "@/lib/studio/agreement";
import { DEFAULT_STUDIO_CONFIG, extraRevisionPrice, effectiveRushFee, normalizeStudioConfig, type StudioConfig } from "@/lib/studio/config";
import { pricedPodcastCatalog, type PodcastCatalog } from "@/lib/podcast";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import type { MixPackage } from "@/lib/types";

export const NO_STORE = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export function fail(error: string, status = 400, extra: Record<string, unknown> = {}) {
  return Response.json({ ok: false, error, ...extra }, { status, headers: NO_STORE });
}

export function ok(data: Record<string, unknown> = {}) {
  return Response.json({ ok: true, ...data }, { headers: NO_STORE });
}

export function logError(label: string, err: unknown) {
  console.error(`[studio:${label}]`, err instanceof Error ? err.message : err);
}

export async function loadStudioConfig(admin: SupabaseClient | null = createServiceRoleClient()): Promise<StudioConfig> {
  if (!admin) return DEFAULT_STUDIO_CONFIG;
  try {
    const { data, error } = await admin.from("studio_booking_settings").select("config").eq("id", "main").maybeSingle();
    if (error) throw new Error(error.message);
    return normalizeStudioConfig(data?.config ?? {});
  } catch (err) {
    logError("config", err);
    return DEFAULT_STUDIO_CONFIG;
  }
}

export async function saveStudioConfig(admin: SupabaseClient, config: StudioConfig) {
  const { error } = await admin
    .from("studio_booking_settings")
    .upsert({ id: "main", config, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) throw new Error(error.message);
}

let cachedSecret = "";
export async function tokenSecret(admin: SupabaseClient) {
  const env = process.env.BOOKING_TOKEN_SECRET?.trim();
  if (env) return env;
  if (cachedSecret) return cachedSecret;
  const { data, error } = await admin.from("studio_booking_settings").select("token_secret").eq("id", "main").maybeSingle();
  if (error || !data?.token_secret) throw new Error(error?.message ?? "Booking token secret missing.");
  cachedSecret = String(data.token_secret);
  return cachedSecret;
}

export type ServiceOverride = {
  serviceId: string;
  saveBadge: number | null;
  promoBadge: string;
  turnaroundLabel: string;
  revisionsLabel: string;
  salePrice: number | null;
};

export async function loadOverrides(admin: SupabaseClient | null): Promise<Map<string, ServiceOverride>> {
  const map = new Map<string, ServiceOverride>();
  if (!admin) return map;
  const { data, error } = await admin.from("studio_service_overrides").select("*");
  if (error) {
    logError("overrides", error.message);
    return map;
  }
  for (const row of data ?? []) {
    map.set(String(row.service_id), {
      serviceId: String(row.service_id),
      saveBadge: row.save_badge == null ? null : Number(row.save_badge),
      promoBadge: String(row.promo_badge ?? ""),
      turnaroundLabel: String(row.turnaround_label ?? ""),
      revisionsLabel: String(row.revisions_label ?? ""),
      salePrice: row.sale_price == null ? null : Number(row.sale_price),
    });
  }
  return map;
}

export function applyPackageOverrides(pkg: MixPackage, overrides: Map<string, ServiceOverride>, config: StudioConfig): MixPackage {
  const o = overrides.get(pkg.id);
  const rush = effectiveRushFee(pkg.rush, config.addons.rush);
  if (!o) return rush === pkg.rush ? pkg : { ...pkg, rush };
  return {
    ...pkg,
    rush,
    saveBadge: o.saveBadge,
    ...(o.promoBadge ? { promoBadge: o.promoBadge } : {}),
    ...(o.turnaroundLabel ? { turnaroundLabel: o.turnaroundLabel } : {}),
    ...(o.revisionsLabel ? { revisionsLabel: o.revisionsLabel } : {}),
  };
}

export function extraRevisionFee(config: StudioConfig) {
  return extraRevisionPrice(config);
}

export function livePodcastCatalog(catalog: PodcastCatalog, overrides: Map<string, ServiceOverride>, config: StudioConfig) {
  const merged: PodcastCatalog = {
    settings: {
      ...catalog.settings,
      queueSkipEnabled: catalog.settings.queueSkipEnabled && config.addons["queue-skip"].visible,
      rushEnabled: catalog.settings.rushEnabled && config.addons.rush.visible,
    },
    tiers: catalog.tiers.map((tier) => {
      const o = overrides.get(tier.id);
      return o
        ? { ...tier, salePrice: o.salePrice, ...(o.saveBadge === 0 ? { hideSaveBadge: true } : {}), promoBadge: o.promoBadge, turnaroundLabel: o.turnaroundLabel, revisionsLabel: o.revisionsLabel }
        : tier;
    }),
  };
  return pricedPodcastCatalog(merged, (fee) => effectiveRushFee(fee, config.addons.rush));
}

export function agreementHash(a: Pick<ServiceAgreement, "version" | "title" | "body">) {
  return createHash("sha256").update(`${a.version}\n${a.title}\n${a.body}`, "utf8").digest("hex");
}

export function mapAgreement(row: Record<string, unknown>): ServiceAgreement {
  return {
    version: String(row.version),
    title: String(row.title),
    body: sanitizeAgreementBody(String(row.body_markdown_or_html ?? "")),
    effectiveAt: String(row.effective_at),
  };
}

/** Throws on read errors so checkout never records acceptance of the wrong version. */
export async function loadActiveAgreement(admin: SupabaseClient): Promise<ServiceAgreement> {
  const { data, error } = await admin.from("service_agreements").select("*").eq("is_active", true).maybeSingle();
  if (error) throw new Error(error.message);
  if (data) return mapAgreement(data);
  const latest = await admin.from("service_agreements").select("*").order("created_at", { ascending: false }).limit(1);
  if (latest.error) throw new Error(latest.error.message);
  if (latest.data?.[0]) return mapAgreement(latest.data[0]);
  throw new Error("No service agreement is published.");
}

export async function loadPublicAgreement(): Promise<ServiceAgreement> {
  const admin = createServiceRoleClient();
  if (!admin) return DEFAULT_AGREEMENT;
  try {
    return await loadActiveAgreement(admin);
  } catch (err) {
    logError("agreement", err);
    return DEFAULT_AGREEMENT;
  }
}

export async function loadAgreementVersion(version: string): Promise<ServiceAgreement | null> {
  const admin = createServiceRoleClient();
  if (!admin || !version || version.length > 40) return null;
  const { data } = await admin.from("service_agreements").select("*").eq("version", version).maybeSingle();
  return data ? mapAgreement(data) : null;
}
