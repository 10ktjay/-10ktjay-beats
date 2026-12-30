import {
  AMBIENT_VOLUME_DEFAULT,
  clampAmbientVolume,
} from "@/lib/ambient-bed";
import { ALL_BOOK_PACKAGES, LICENSES } from "@/lib/catalog";
import { PRODUCER_CREDIT, PRODUCER_NAME, STUDIO_EMAIL } from "@/lib/brand";
import { NEWSLETTER_LOCK_HEADLINE, NEWSLETTER_LOCK_SUBCOPY } from "@/lib/newsletter-lock";
import { DEFAULT_TIP_JAR, mergeTipJar, type TipJarSettings } from "@/lib/tip-jar";
import { presentBundlePackage } from "@/lib/merch";
import { PODCAST_FAQ } from "@/lib/podcast";
import type { MixPackage } from "@/lib/types";

export type SaleCategoryId = "packages" | "beats" | "packs" | "vault" | "photos";

export type MasterSaleSettings = {
  enabled: boolean;
  /** percent = % off regular; fixed = absolute sale price for selected items */
  mode: "percent" | "fixed";
  percent_off: number;
  fixed_price: number;
  label: string;
  /** ISO datetime local/UTC string; empty = no expiry */
  expires_at: string;
  selected: Record<SaleCategoryId, string[]>;
};

export type SiteSettings = {
  license_basic: number;
  license_premium: number;
  license_exclusive: number;
  mastering_addon: number;
  multi_beat_discount_pct: number;
  hero_headline: string;
  hero_subheadline: string;
  hero_cta: string;
  newsletter_title: string;
  newsletter_body: string;
  legal_entity: string;
  legal_dba: string;
  notify_email: string;
  reply_email: string;
  terms_consent_copy: string;
  master_sale: MasterSaleSettings;
  tip_jar: TipJarSettings;
  ambient_enabled: boolean;
  ambient_volume: number;
};

export const SALE_CATEGORIES: Array<{ id: SaleCategoryId; label: string }> = [
  { id: "packages", label: "Packages" },
  { id: "beats", label: "Beats" },
  { id: "packs", label: "Packs" },
  { id: "vault", label: "Vault" },
  { id: "photos", label: "Photos" },
];

export function defaultMasterSale(): MasterSaleSettings {
  return {
    enabled: false,
    mode: "percent",
    percent_off: 20,
    fixed_price: 19.99,
    label: "FLASH SALE",
    expires_at: "",
    selected: {
      packages: [],
      beats: [],
      packs: [],
      vault: [],
      photos: [],
    },
  };
}

export function mergeMasterSale(raw: unknown): MasterSaleSettings {
  const base = defaultMasterSale();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const record = raw as Record<string, unknown>;
  if (typeof record.enabled === "boolean") base.enabled = record.enabled;
  if (record.mode === "percent" || record.mode === "fixed") base.mode = record.mode;
  const pct = Number(record.percent_off);
  if (Number.isFinite(pct)) base.percent_off = Math.min(100, Math.max(0, pct));
  const fixed = Number(record.fixed_price);
  if (Number.isFinite(fixed)) base.fixed_price = Math.max(0, fixed);
  if (typeof record.label === "string") base.label = record.label.trim().slice(0, 48);
  if (typeof record.expires_at === "string") base.expires_at = record.expires_at.trim();
  else if (record.expires_at == null) base.expires_at = "";
  const selected = record.selected;
  if (selected && typeof selected === "object" && !Array.isArray(selected)) {
    const bag = selected as Record<string, unknown>;
    for (const key of Object.keys(base.selected) as SaleCategoryId[]) {
      const list = bag[key];
      if (Array.isArray(list)) {
        base.selected[key] = [...new Set(list.map((id) => String(id).trim()).filter(Boolean))];
      }
    }
  }
  return base;
}

export type SiteSection = {
  id: string;
  label: string;
  is_visible: boolean;
  sort_order: number;
};

export type FaqCategoryId =
  | "beats-licensing"
  | "mixing-bookings"
  | "reactions-community"
  | "payments-support";

export type FaqRow = {
  id: string;
  question: string;
  answer: string;
  category: FaqCategoryId;
  is_active: boolean;
  sort_order: number;
};

export const FAQ_CATEGORIES: Array<{ id: FaqCategoryId; label: string }> = [
  { id: "beats-licensing", label: "Beats & Licensing" },
  { id: "mixing-bookings", label: "Mixing/Mastering & Bookings" },
  { id: "reactions-community", label: "Reactions/Map & Community" },
  { id: "payments-support", label: "Payments/Promo/Support" },
];

export function isFaqCategoryId(value: unknown): value is FaqCategoryId {
  return (
    value === "beats-licensing" ||
    value === "mixing-bookings" ||
    value === "reactions-community" ||
    value === "payments-support"
  );
}

export function faqCategoryLabel(id: FaqCategoryId | string | null | undefined) {
  const match = FAQ_CATEGORIES.find((row) => row.id === id);
  return match?.label ?? "General";
}

export function normalizeFaqCategory(value: unknown): FaqCategoryId {
  return isFaqCategoryId(value) ? value : "beats-licensing";
}

export type ServicePackageRow = MixPackage & {
  is_popular: boolean;
  is_active: boolean;
  sort_order: number;
};

export type PromoDiscountType = "percent" | "custom";

export type PromoRow = {
  id: string;
  code: string;
  label: string;
  percent_off: number | null;
  amount_off: number | null;
  discount_type: PromoDiscountType;
  custom_price: number | null;
  /** ["all"] or category ids: packages | beats | packs | vault | photos */
  applies_to: Array<"all" | SaleCategoryId>;
  expires_at: string | null;
  max_uses: number | null;
  uses_count: number;
  is_active: boolean;
};

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  license_basic: LICENSES[0]?.price ?? 39.99,
  license_premium: LICENSES[1]?.price ?? 129.99,
  license_exclusive: LICENSES[2]?.price ?? 750,
  mastering_addon: 15,
  multi_beat_discount_pct: 0,
  hero_headline: "10K UNDERGROUNDMIX",
  hero_subheadline:
    "Lease beats with clear tiers, or book mix/master and video editing — pricing up front, stems when you need them.",
  hero_cta: "Shop beats",
  newsletter_title: NEWSLETTER_LOCK_HEADLINE,
  newsletter_body: NEWSLETTER_LOCK_SUBCOPY,
  legal_entity: "10K UNDERGROUNDMIX",
  legal_dba: `p/k/a ${PRODUCER_NAME}`,
  notify_email: STUDIO_EMAIL,
  reply_email: STUDIO_EMAIL,
  terms_consent_copy: `I confirm I own or have cleared rights to any music, footage, logos, and likenesses submitted, and will credit “${PRODUCER_CREDIT}” where required.`,
  master_sale: defaultMasterSale(),
  tip_jar: { ...DEFAULT_TIP_JAR, presets: [...DEFAULT_TIP_JAR.presets] },
  ambient_enabled: false,
  ambient_volume: AMBIENT_VOLUME_DEFAULT,
};

export const DEFAULT_SITE_SECTIONS: SiteSection[] = [
  { id: "hero", label: "Hero", is_visible: true, sort_order: 0 },
  { id: "catalog", label: "Beats Catalog", is_visible: true, sort_order: 1 },
  { id: "faq", label: "FAQ", is_visible: true, sort_order: 2 },
  { id: "contact", label: "Contact", is_visible: true, sort_order: 3 },
  { id: "newsletter", label: "Newsletter Modal", is_visible: true, sort_order: 4 },
];

/** Recommended FAQs — editable in OCC; seed only when empty or via Load Recommended. */
export const DEFAULT_FAQS: Array<{
  question: string;
  answer: string;
  category: FaqCategoryId;
  sort_order: number;
}> = [
  {
    category: "beats-licensing",
    question: "What license do I need?",
    answer: `Basic Lease is MP3. Premium Lease is untagged 24-bit WAV + stems. Exclusive Rights is an exclusive instrumental license that pulls the beat from the store. Credit “${PRODUCER_CREDIT}”. Full terms are on /licensing. Confused before you buy? Use Contact.`,
    sort_order: 0,
  },
  {
    category: "beats-licensing",
    question: "Why are previews tagged and only ~45 seconds?",
    answer:
      "Storefront listening is a tagged ~45-second preview. After purchase you download the untagged lease files from Your studio, not the tagged preview stream.",
    sort_order: 1,
  },
  {
    category: "beats-licensing",
    question: "Can I upgrade my lease later?",
    answer: `Yes. Email ${STUDIO_EMAIL} with your order number to upgrade toward Premium or Exclusive while the beat is still available. You pay the difference. Upgrades stop once Exclusive has sold.`,
    sort_order: 2,
  },
  {
    category: "beats-licensing",
    question: "What happens when Exclusive sells?",
    answer:
      "The beat is marked sold and removed from lease sale. Earlier non-exclusive leases stay valid. New Basic/Premium checkouts are blocked.",
    sort_order: 3,
  },
  {
    category: "beats-licensing",
    question: "Do Premium and Exclusive include stems?",
    answer:
      "Yes. Premium and Exclusive include tracked-out stems plus untagged 24-bit WAV. Basic Lease is MP3 only.",
    sort_order: 4,
  },
  {
    category: "mixing-bookings",
    question: "How long does mixing / mastering take?",
    answer:
      "Mastering Only 2–3 business days, Vocal Mix 3–5, Full Mix Only and Full Mix + Master 5–7, 3-Track / 5-Track bundles 7–14, Full Album Mix & Master 3–4 weeks. Same-project 3-Track / 5-Track EP packs must be redeemed within 30 days. Queue Skip is $30.00 and does not shorten the clock. Rush Turnaround is a separate add-on: +$50.00 on qualifying tiers, Full Album Mix & Master +$350.00. Select both for front-of-line intake and faster delivery.",
    sort_order: 5,
  },
  {
    category: "mixing-bookings",
    question: "How many revisions are included?",
    answer:
      "Mixing and mastering include 2–3 revisions. Podcast Editing, video clips, and video editing include 1–2. Each package shows its count when you book. Extra revision is +$25.00 at booking. Send all notes for a round together from your booking page.",
    sort_order: 6,
  },
  {
    category: "mixing-bookings",
    question: "Can I book a custom beat?",
    answer: `Yes. Use Contact with references, BPM/key, deadline, and budget. Custom instrumentals are quoted separately from store leases.`,
    sort_order: 7,
  },
  {
    category: "mixing-bookings",
    question: "How should I send mix files?",
    answer:
      "Export 24-bit WAV stems or a stereo bounce, name files clearly (Lead Vox, Adlibs, Kick, 808, etc.) and zip them (recommended), or share a Drive / Dropbox / WeTransfer link. Individual mixed stems are +$35.00 per track and are offered only inside the booking form.",
    sort_order: 8,
  },
  {
    category: "mixing-bookings",
    question: "What is Instant AI Master?",
    answer:
      "Instant AI Master is $15.00, or 1 free newsletter perk per email. Use it when you need a quick instant master or do not have time to wait on a studio turnaround. It is an automated loudness pass that complements human mixing and mastering. It does not replace Book Me studio work.",
    sort_order: 9,
  },
  {
    category: "mixing-bookings",
    question: "How do video clips and editing work?",
    answer:
      "Single Video Clip $25 (about 3 days), 6-Clip Pack $120 (about 5 days, save $30), 20-Clip Pack $350 (about 7 days, save $150). Visualizer / Lyric Video $175 and Video Editing $225 are about 7 days, and the Complete Release Bundle is $650 (7–14 days). Delivery is a download ZIP. Rush fees are listed on each /book card. Confused before you book? Use Contact.",
    sort_order: 10,
  },
  {
    category: "reactions-community",
    question: "Is the Reactions map anonymous?",
    answer:
      "Yes, your exact location stays anonymous. The map does not track or ping your device—you just type in your city and state (for example, Jacksonville, FL), and only that general area appears on /react if you opt in.",
    sort_order: 11,
  },
  {
    category: "reactions-community",
    question: "What is the Vault?",
    answer:
      "Vault is drops, freebies, and archive listens, separate from paid beat leases on /beats.",
    sort_order: 12,
  },
  {
    category: "payments-support",
    question: "How do I get my files after checkout?",
    answer:
      "Beat files appear on the confirmation screen and in Account downloads. For studio bookings, add your files when you book and check out with a 50% deposit or pay-in-full. Preview your work, request revisions, and download final files from My bookings or the link in your confirmation email. Remaining 50% balance is due upon completion before final files are unlocked; final files are retained in R2 for 30 days after full payment.",
    sort_order: 13,
  },
  {
    category: "payments-support",
    question: "What is the refund policy?",
    answer: `Beat leases are final once files are delivered. All 50% deposits are strictly non-refundable under any circumstances (no refunds on cancellations, reschedules, or no-shows). Full policy at /refund-policy. If you are unsure, use Contact before booking or buying.`,
    sort_order: 14,
  },
  {
    category: "mixing-bookings",
    question: PODCAST_FAQ.question,
    answer: PODCAST_FAQ.answer,
    sort_order: 15,
  },
];

const POPULAR_PACKAGE_IDS = new Set(["clip-6", "clip-20", "remote-drop"]);

export function packagesFromStatic(): ServicePackageRow[] {
  return ALL_BOOK_PACKAGES.map((pkg, index) => ({
    ...pkg,
    is_popular: POPULAR_PACKAGE_IDS.has(pkg.id),
    is_active: true,
    sort_order: index,
  }));
}

export function mapPackageRow(row: Record<string, unknown>): ServicePackageRow {
  const includes = Array.isArray(row.includes)
    ? (row.includes as unknown[]).map(String)
    : typeof row.includes === "string"
      ? (() => {
          try {
            return JSON.parse(row.includes) as string[];
          } catch {
            return [];
          }
        })()
      : [];
  const overrideRaw = row.sale_price_override;
  const overrideNum = overrideRaw == null || overrideRaw === "" ? NaN : Number(overrideRaw);
  return {
    id: String(row.id),
    category: (row.category as MixPackage["category"]) || "mix",
    name: String(row.name ?? ""),
    summary: String(row.summary ?? ""),
    includes,
    price: Number(row.price ?? 0),
    days: Number(row.days ?? 1),
    daysMax: row.days_max == null ? undefined : Number(row.days_max),
    rush: Number(row.rush ?? 0),
    salePrice: Number.isFinite(overrideNum) ? Math.round(overrideNum * 100) / 100 : null,
    is_popular: Boolean(row.is_popular),
    is_active: row.is_active !== false,
    sort_order: Number(row.sort_order ?? 0),
  };
}

export function mergeSettings(raw: unknown): SiteSettings {
  const base: SiteSettings = {
    ...DEFAULT_SITE_SETTINGS,
    master_sale: defaultMasterSale(),
    tip_jar: { ...DEFAULT_TIP_JAR, presets: [...DEFAULT_TIP_JAR.presets] },
  };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const record = raw as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_SITE_SETTINGS) as Array<keyof SiteSettings>) {
    if (key === "master_sale") {
      if (record.master_sale !== undefined) {
        base.master_sale = mergeMasterSale(record.master_sale);
      }
      continue;
    }
    if (key === "tip_jar") {
      if (record.tip_jar !== undefined) {
        base.tip_jar = mergeTipJar(record.tip_jar);
      }
      continue;
    }
    if (key === "ambient_volume") {
      if (record.ambient_volume !== undefined) {
        base.ambient_volume = clampAmbientVolume(Number(record.ambient_volume));
      }
      continue;
    }
    const value = record[key];
    if (value == null) continue;
    if (typeof DEFAULT_SITE_SETTINGS[key] === "boolean") {
      if (typeof value === "boolean") (base[key] as boolean) = value;
    } else if (typeof DEFAULT_SITE_SETTINGS[key] === "number") {
      const num = Number(value);
      if (Number.isFinite(num)) (base[key] as number) = num;
    } else if (typeof value === "string") {
      (base[key] as string) = value;
    }
  }
  return base;
}

/** Public storefront copy. Inbox addresses and admin audio prefs stay off this payload. */
export function publicSiteSettings(settings: SiteSettings): SiteSettings {
  return {
    ...settings,
    notify_email: "",
    reply_email: "",
    ambient_enabled: false,
    ambient_volume: AMBIENT_VOLUME_DEFAULT,
  };
}

export function toMixPackage(row: ServicePackageRow): MixPackage {
  return presentBundlePackage({
    id: row.id,
    category: row.category,
    name: row.name,
    price: row.price,
    days: row.days,
    daysMax: row.daysMax,
    rush: row.rush,
    summary: row.summary,
    includes: row.includes,
    salePrice: row.salePrice ?? null,
  });
}
