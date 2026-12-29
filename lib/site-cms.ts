import {
  AMBIENT_VOLUME_DEFAULT,
  clampAmbientVolume,
} from "@/lib/ambient-bed";
import { ALL_BOOK_PACKAGES, LICENSES } from "@/lib/catalog";
import { PRODUCER_CREDIT, PRODUCER_NAME, STUDIO_EMAIL } from "@/lib/brand";
import { NEWSLETTER_LOCK_HEADLINE, NEWSLETTER_LOCK_SUBCOPY } from "@/lib/newsletter-lock";
import { DEFAULT_TIP_JAR, mergeTipJar, type TipJarSettings } from "@/lib/tip-jar";
import { presentBundlePackage } from "@/lib/merch";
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
  mastering_addon: 5,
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
  // Beats & Licensing (5)
  {
    category: "beats-licensing",
    question: "What license do I need?",
    answer: `Basic Lease (MP3) for smaller releases; Premium Lease (untagged 24-bit WAV + stems) for wider releases and DAW edits; Exclusive Rights for an exclusive instrumental license that pulls the beat from the store. Required credit “${PRODUCER_CREDIT}”. Live prices live on /beats and in OCC Pricing.`,
    sort_order: 0,
  },
  {
    category: "beats-licensing",
    question: "Why are previews tagged and only ~45 seconds?",
    answer:
      "Storefront listening is a tagged preview window (about 45 seconds) so you can audition the beat without unlocking full delivery. After purchase you download the untagged lease files from Your studio — not the tagged preview stream.",
    sort_order: 1,
  },
  {
    category: "beats-licensing",
    question: "Can I upgrade my lease later?",
    answer: `Yes. If you already hold a Basic or Premium lease on a beat that is still available, email ${STUDIO_EMAIL} with your order number to upgrade toward Premium or Exclusive. You pay the difference against the current tier price (promo/sale rules may apply). Upgrades stop once Exclusive has sold.`,
    sort_order: 2,
  },
  {
    category: "beats-licensing",
    question: "What happens when Exclusive sells?",
    answer:
      "Once Exclusive Rights clear, that beat is marked sold and removed from lease sale. Non-exclusive leases bought earlier remain valid under their original terms; new Basic/Premium checkouts are blocked. If you need custom paper beyond the standard exclusive license, request it before checkout.",
    sort_order: 3,
  },
  {
    category: "beats-licensing",
    question: "Do Premium and Exclusive include stems?",
    answer:
      "Yes. Premium Lease and Exclusive Rights include tracked-out stems plus untagged 24-bit WAV. Basic Lease is MP3 only. Stems import into Pro Tools, FL Studio, Ableton, Logic, Studio One, Cubase, and similar DAWs.",
    sort_order: 4,
  },
  // Mixing/Mastering & Bookings (3)
  {
    category: "mixing-bookings",
    question: "How long does mixing / mastering take?",
    answer:
      "Typical turnarounds (editable per package in OCC): Mastering ~2 days, Vocal Mix ~4 days, Full Mix+Master ~7 days, Full Review ~3 days, Full Album Mix & Master ~21 days. Rush is +$50 on Intermediate packages (listed on /book). Full Album rush is +$350.00. Video clips: Single $14, 6-Clip Pack $60, 20-Clip Pack $200 (rush +$15 / +$15 / +$40) — usually 3–7 days depending on the tier.",
    sort_order: 5,
  },
  {
    category: "mixing-bookings",
    question: "How many revisions are included?",
    answer:
      "Intermediate Studio packages include 2–3 revision rounds (listed on each /book card). Need another pass after that? Add Extra revision (+$25) at booking, or ask before work continues. Send consolidated notes in one pass when you can — it keeps turnaround tight.",
    sort_order: 6,
  },
  {
    category: "mixing-bookings",
    question: "Can I book a custom beat?",
    answer: `Yes. Use Contact or email ${STUDIO_EMAIL} with references, BPM/key targets, deadline, and budget. Custom instrumentals are quoted separately from store leases; buyer-scoped custom prices can also be set in OCC when you already have a deal.`,
    sort_order: 7,
  },
  // Reactions/Map & Community (2)
  {
    category: "reactions-community",
    question: "Is the Reactions map anonymous?",
    answer:
      "You control what goes public. Reactions only appear on /react when you opt into a public pin. Q&A and Stories follow the same visibility rules — hidden or deleted items never show on the map. Anyone can submit. Tory still dips into free submissions sometimes. Patreon members get first dibs and help pick what hits the stream and the voting ballot. You don't need a paid membership to join or participate — Patreon has a free option too. Everyone gets access to submit and hang out; paid members just get first dibs and priority voting. Discord: #music-beats-and-samples, #reaction-and-movie-picks, #qa-and-story-times, #anon-stories, #ballot-picks.",
    sort_order: 8,
  },
  {
    category: "reactions-community",
    question: "What is the Vault?",
    answer:
      "Vault is the drops area for tagged tapes, freebies, and archive listens — separate from paid beat leases on /beats. Some vault items are free; others unlock with a one-off purchase. Community tiers live on Patreon, including a free option. Beat leases, mixing/mastering, and video editing bookings stay on 10kundergroundmix.com.",
    sort_order: 9,
  },
  // Payments/Promo/Support (2)
  {
    category: "payments-support",
    question: "Where do my files go after checkout?",
    answer:
      "Right after checkout, you'll get instant access to your files on the confirmation screen and inside your Account downloads anytime. We also email you a receipt with a direct Download Your Files link—no oversized email attachments to worry about.",
    sort_order: 10,
  },
  {
    category: "payments-support",
    question: "What is the refund policy?",
    answer: `Beat leases are final once files are delivered. Corrupt or wrong-file replacements: email ${STUDIO_EMAIL} within 24 hours. Exclusive can be refunded only before the beat is marked sold and files are sent. Studio booking deposits follow the cancel windows on /refund-policy.`,
    sort_order: 11,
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
