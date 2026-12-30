import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { resolveBookingDownloadUrl } from "@/lib/booking-download";
import { packageById, QUEUE_SKIP_FEE } from "@/lib/catalog";
import { isHttpUrl, money } from "@/lib/format";
import { loadPackages, loadSettings, mapFaqRow } from "@/lib/owner-cms-server";
import {
  DEFAULT_PODCAST_CATALOG,
  DEFAULT_PODCAST_SETTINGS,
  DEFAULT_PODCAST_TIERS,
  isPodcastPackageId,
  PODCAST_FAQ,
  podcastGroup,
  podcastGroupFromId,
  podcastRevisionsLabel,
  podcastToMixPackage,
  podcastTurnaroundLabel,
  toCents,
  type PodcastBookingSummary,
  type PodcastCatalog,
  type PodcastChecklistItem,
  type PodcastGroup,
  type PodcastSettings,
  type PodcastTier,
} from "@/lib/podcast";
import { resolvePackagePrice } from "@/lib/pricing";
import { toMixPackage, type FaqRow } from "@/lib/site-cms";

type Row = Record<string, unknown>;

const dollars = (min: number, max: number, label: string) =>
  z
    .number({ error: `${label} must be a number.` })
    .min(min, `${label} must be at least $${min}.`)
    .max(max, `${label} must be $${max} or less.`)
    .transform((value) => toCents(value) / 100);

const whole = (min: number, max: number, label: string) =>
  z
    .number({ error: `${label} must be a number.` })
    .int(`${label} must be a whole number.`)
    .min(min, `${label} must be at least ${min}.`)
    .max(max, `${label} must be ${max} or less.`);

export const podcastTierSchema = z
  .object({
    id: z.string().refine((id) => DEFAULT_PODCAST_TIERS.some((item) => item.id === id), "Unknown podcast tier."),
    title: z.string().trim().min(2, "Title needs at least 2 characters.").max(60, "Keep the title under 60 characters."),
    description: z.string().trim().max(800, "Keep the description under 800 characters."),
    // $1 minimum keeps a 50% deposit above Stripe's $0.50 floor.
    price: dollars(1, 10000, "Price"),
    days: whole(1, 90, "Turnaround"),
    daysMax: whole(1, 90, "Maximum turnaround"),
    revisions: whole(0, 20, "Revisions"),
    rush: dollars(0, 5000, "Rush fee"),
    rushEnabled: z.boolean(),
    queueSkipEnabled: z.boolean(),
    popular: z.boolean(),
    savingsMode: z.enum(["auto", "custom", "off"]),
    savingsCustom: dollars(0, 10000, "SAVE amount"),
    active: z.boolean(),
  })
  .refine((item) => item.daysMax >= item.days, "Maximum turnaround cannot be shorter than the minimum.")
  .refine((item) => !item.rushEnabled || item.rush > 0, "Set a rush fee above $0 or turn Rush off for this tier.")
  .refine(
    (item) => item.savingsMode !== "custom" || item.savingsCustom > 0,
    "Set a SAVE amount above $0 or hide the badge.",
  )
  .refine(
    (item) => item.savingsMode !== "auto" || podcastGroupFromId(item.id) === "bundle",
    "Automatic savings only apply to bundles.",
  );

export const podcastSettingsSchema = z.object({
  intro: z.string().trim().max(500, "Keep the intro under 500 characters."),
  checklist: z
    .array(
      z.object({
        label: z.string().trim().max(60, "Keep checklist labels under 60 characters."),
        text: z.string().trim().min(1, "Each checklist item needs text.").max(600, "Keep checklist items under 600 characters."),
      }),
    )
    .max(10, "Use 10 checklist items or fewer."),
  queueSkipEnabled: z.boolean(),
  rushEnabled: z.boolean(),
});

function mapTier(row: Row): PodcastTier {
  return {
    id: String(row.id),
    group: row.tier_group as PodcastGroup,
    minutes: Number(row.minutes),
    title: String(row.title ?? ""),
    description: String(row.description ?? ""),
    price: Number(row.price),
    days: Number(row.days),
    daysMax: Number(row.days_max ?? row.days),
    revisions: Number(row.revisions ?? 0),
    rush: Number(row.rush ?? 0),
    rushEnabled: row.rush_enabled !== false,
    queueSkipEnabled: row.queue_skip_enabled !== false,
    popular: row.is_popular === true,
    savingsMode: row.savings_mode === "auto" || row.savings_mode === "custom" ? row.savings_mode : "off",
    savingsCustom: Number(row.savings_custom ?? 0),
    active: row.is_active !== false,
    sortOrder: Number(row.sort_order ?? 0),
  };
}

export function tierToRow(item: z.infer<typeof podcastTierSchema>) {
  return {
    title: item.title,
    description: item.description,
    price: item.price,
    days: item.days,
    days_max: item.daysMax,
    revisions: item.revisions,
    rush: item.rush,
    rush_enabled: item.rushEnabled,
    queue_skip_enabled: item.queueSkipEnabled,
    is_popular: item.popular,
    savings_mode: item.savingsMode,
    savings_custom: item.savingsCustom,
    is_active: item.active,
    updated_at: new Date().toISOString(),
  };
}

function mapChecklist(raw: unknown): PodcastChecklistItem[] {
  if (!Array.isArray(raw)) return DEFAULT_PODCAST_SETTINGS.checklist;
  return raw.map((item) => {
    const record = (item ?? {}) as Row;
    return { label: String(record.label ?? ""), text: String(record.text ?? "") };
  });
}

function mapSettings(row: Row): PodcastSettings {
  return {
    intro: String(row.intro ?? ""),
    checklist: mapChecklist(row.checklist),
    queueSkipEnabled: row.queue_skip_enabled !== false,
    rushEnabled: row.rush_enabled !== false,
  };
}

export function settingsToRow(settings: PodcastSettings) {
  return {
    intro: settings.intro,
    checklist: settings.checklist,
    queue_skip_enabled: settings.queueSkipEnabled,
    rush_enabled: settings.rushEnabled,
    updated_at: new Date().toISOString(),
  };
}

/** Throws when the live catalog cannot be read, so checkout never charges stale defaults. */
export async function loadPodcastCatalog(
  admin: SupabaseClient,
): Promise<PodcastCatalog & { faqId: string | null }> {
  const [tiers, settings] = await Promise.all([
    admin.from("podcast_tiers").select("*").order("sort_order", { ascending: true }),
    admin.from("podcast_settings").select("*").eq("id", "main").maybeSingle(),
  ]);
  if (tiers.error) throw new Error(tiers.error.message);
  if (settings.error) throw new Error(settings.error.message);
  if (!tiers.data?.length || !settings.data) throw new Error("Podcast catalog is not seeded.");
  const row = settings.data as Row;
  return {
    tiers: (tiers.data as Row[]).map(mapTier),
    settings: mapSettings(row),
    faqId: row.faq_id ? String(row.faq_id) : null,
  };
}

/** Queue Skip shares the existing `queue-skip` package price. */
export async function loadQueueSkipFee(admin: SupabaseClient) {
  const [rows, settings] = await Promise.all([loadPackages(admin, false), loadSettings(admin)]);
  const row = rows.find((item) => item.id === "queue-skip");
  const pack = row ? toMixPackage(row) : packageById("queue-skip");
  return pack ? resolvePackagePrice(pack, settings).amount : QUEUE_SKIP_FEE;
}

/** The linked FAQ row, or the default question if "Replace with recommended" recreated it. */
export async function loadPodcastFaq(admin: SupabaseClient, faqId: string | null): Promise<FaqRow | null> {
  if (faqId) {
    const { data } = await admin.from("faqs").select("*").eq("id", faqId).maybeSingle();
    if (data) return mapFaqRow(data as Row);
  }
  const { data } = await admin.from("faqs").select("*").eq("question", PODCAST_FAQ.question).limit(1);
  const row = data?.[0] as Row | undefined;
  return row ? mapFaqRow(row) : null;
}

export type PodcastBookingDetail = {
  booking_id: string;
  tier_id: string;
  tier_group: PodcastGroup;
  turnaround_label: string | null;
  revisions: number | null;
  desired_date: string | null;
  rush_cents: number;
  queue_skip_cents: number;
  extra_revision_cents: number;
  savings_cents: number;
  extra_link: string | null;
  amount_paid_cents: number | null;
  paid_at: string | null;
};

export async function insertPodcastBookingDetail(admin: SupabaseClient, detail: Row) {
  const { error } = await admin.from("podcast_booking_details").insert(detail);
  if (error) console.error("[podcast:detail]", error.message);
}

export async function updatePodcastBookingDetail(admin: SupabaseClient, bookingId: string, patch: Row) {
  const { error } = await admin
    .from("podcast_booking_details")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("booking_id", bookingId);
  if (error) console.error("[podcast:detail]", error.message);
}

export async function loadPodcastBookingDetails(admin: SupabaseClient, ids: string[]) {
  const map = new Map<string, PodcastBookingDetail>();
  if (!ids.length) return map;
  const { data, error } = await admin.from("podcast_booking_details").select("*").in("booking_id", ids);
  if (error) {
    console.error("[podcast:detail]", error.message);
    return map;
  }
  for (const row of (data ?? []) as PodcastBookingDetail[]) map.set(row.booking_id, row);
  return map;
}

/** Package for post-checkout emails: the name and terms captured when the booking was made. */
export async function podcastPackageForBooking(
  admin: SupabaseClient,
  booking: { id: string; package_id?: string | null; package_name?: string | null },
) {
  const id = String(booking.package_id ?? "");
  if (!isPodcastPackageId(id)) return null;
  const [catalog, details] = await Promise.all([
    loadPodcastCatalog(admin).catch(() => DEFAULT_PODCAST_CATALOG),
    loadPodcastBookingDetails(admin, [booking.id]),
  ]);
  const item = catalog.tiers.find((row) => row.id === id) ?? DEFAULT_PODCAST_TIERS.find((row) => row.id === id);
  if (!item) return null;
  const detail = details.get(booking.id) ?? null;
  const pack = podcastToMixPackage(item);
  return {
    pack: { ...pack, name: String(booking.package_name || pack.name) },
    turnaround: detail?.turnaround_label || podcastTurnaroundLabel(item),
    detail,
  };
}

export async function summarizePodcastBooking(
  booking: {
    package_id?: string | null;
    payment_option?: string | null;
    quoted_price_cents?: number | null;
    stems_url?: string | null;
    rush?: boolean | null;
  },
  detail: PodcastBookingDetail | undefined,
): Promise<PodcastBookingSummary | null> {
  const group = detail?.tier_group ?? podcastGroupFromId(booking.package_id);
  if (!group) return null;
  const full = booking.payment_option === "full";
  const paid = Boolean(detail?.paid_at);
  const paidCents = detail?.amount_paid_cents ?? 0;
  const quoted = booking.quoted_price_cents ?? 0;
  const plan = full ? "Pay in full" : "50% deposit";
  const paymentStatus = paid
    ? `${full || (quoted > 0 && paidCents >= quoted) ? "Paid in full" : "50% deposit paid"} · ${money(paidCents / 100)}`
    : detail
      ? `Awaiting payment · ${plan}`
      : `Payment not recorded · ${plan}`;
  const download = await resolveBookingDownloadUrl({ stemsUrl: booking.stems_url });
  const extra = detail?.extra_link && isHttpUrl(detail.extra_link) ? detail.extra_link : null;
  const addons: string[] = [];
  if (detail?.queue_skip_cents) addons.push(`Queue Skip ${money(detail.queue_skip_cents / 100)}`);
  if (detail?.rush_cents) addons.push(`Rush Turnaround ${money(detail.rush_cents / 100)}`);
  else if (booking.rush) addons.push("Rush Turnaround");
  if (detail?.extra_revision_cents) addons.push(`Extra revision ${money(detail.extra_revision_cents / 100)}`);
  return {
    groupLabel: `Podcast Editing · ${podcastGroup(group).shortLabel}`,
    paymentStatus,
    paid,
    balanceDue: paid && quoted > paidCents ? money((quoted - paidCents) / 100) : null,
    filesUrl: download.url || null,
    filesLabel: download.url ? (download.label === "R2 upload" ? "Download uploaded file" : download.url) : null,
    extraLink: booking.stems_url && extra && extra !== booking.stems_url ? extra : null,
    addons,
    turnaround: detail?.turnaround_label ?? null,
    revisions: detail?.revisions != null ? podcastRevisionsLabel(detail.revisions) : null,
    desiredDate: detail?.desired_date ?? null,
  };
}
