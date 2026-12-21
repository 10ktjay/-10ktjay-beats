import { ALL_BOOK_PACKAGES, LICENSES } from "@/lib/catalog";
import { PRODUCER_CREDIT, PRODUCER_NAME, STUDIO_EMAIL } from "@/lib/brand";
import { DEFAULT_TIP_JAR, mergeTipJar, type TipJarSettings } from "@/lib/tip-jar";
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

export type FaqRow = {
  id: string;
  question: string;
  answer: string;
  is_active: boolean;
  sort_order: number;
};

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
  license_basic: LICENSES[0]?.price ?? 29.99,
  license_premium: LICENSES[1]?.price ?? 99.99,
  license_exclusive: LICENSES[2]?.price ?? 499,
  mastering_addon: 5,
  multi_beat_discount_pct: 0,
  hero_headline: "10K UNDERGROUNDMIX",
  hero_subheadline:
    "Lease beats with clear tiers, or book mix/master and remote clips — pricing up front, stems when you need them.",
  hero_cta: "Shop leases",
  newsletter_title: "Don't miss a drop",
  newsletter_body: "Get beat-drop alerts, VIP vault peeks, and early booking windows — no spam, just signal.",
  legal_entity: "10K UNDERGROUNDMIX",
  legal_dba: `p/k/a ${PRODUCER_NAME}`,
  notify_email: STUDIO_EMAIL,
  reply_email: STUDIO_EMAIL,
  terms_consent_copy: `I confirm I own or have cleared rights to any music, footage, logos, and likenesses submitted, and will credit “${PRODUCER_CREDIT}” where required.`,
  master_sale: defaultMasterSale(),
  tip_jar: { ...DEFAULT_TIP_JAR, presets: [...DEFAULT_TIP_JAR.presets] },
};

export const DEFAULT_SITE_SECTIONS: SiteSection[] = [
  { id: "hero", label: "Hero", is_visible: true, sort_order: 0 },
  { id: "catalog", label: "Beats Catalog", is_visible: true, sort_order: 1 },
  { id: "faq", label: "Questions / FAQ", is_visible: true, sort_order: 2 },
  { id: "contact", label: "Contact", is_visible: true, sort_order: 3 },
  { id: "newsletter", label: "Newsletter Modal", is_visible: true, sort_order: 4 },
];

export const DEFAULT_FAQS: Array<{ question: string; answer: string; sort_order: number }> = [
  {
    question: "What license do I need?",
    answer: `Basic Lease (MP3, $29.99) for smaller releases; Premium Lease (WAV + Stems, $99.99) when you need untagged WAV and stems; Exclusive Rights ($499.00) is an exclusive instrumental license. Required credit “${PRODUCER_CREDIT}”.`,
    sort_order: 0,
  },
  {
    question: "How do I receive my files?",
    answer:
      "After checkout you get instant access in Your studio (/studio) under Library and Orders — re-download anytime from those tabs.",
    sort_order: 1,
  },
  {
    question: "Will these work in my DAW?",
    answer:
      "Yes. Untagged 24-bit WAV leases and tracked-out stems import cleanly into Avid Pro Tools, FL Studio, Ableton Live, Logic Pro, Studio One, and Cubase.",
    sort_order: 2,
  },
  {
    question: "How long does mixing take?",
    answer:
      "Stereo Mastering is 2 days (+$35 rush), Vocal Mix & Master is 4 days (+$50 rush), Full Stem Mix & Master is 7 days (+$75 rush), and Full Album Mix & Master is 21 days (+$350 rush).",
    sort_order: 3,
  },
  {
    question: "What is the refund policy?",
    answer:
      "Beat leases are final once files are delivered. Corrupt or wrong-file replacements: email 10ktjaybooking@gmail.com within 24 hours.",
    sort_order: 4,
  },
];

export function packagesFromStatic(): ServicePackageRow[] {
  return ALL_BOOK_PACKAGES.map((pkg, index) => ({
    ...pkg,
    is_popular: pkg.id === "remote-drop",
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
    const value = record[key];
    if (value == null) continue;
    if (typeof DEFAULT_SITE_SETTINGS[key] === "number") {
      const num = Number(value);
      if (Number.isFinite(num)) (base[key] as number) = num;
    } else if (typeof value === "string") {
      (base[key] as string) = value;
    }
  }
  return base;
}

/** Public storefront copy. Inbox addresses stay on the owner settings API. */
export function publicSiteSettings(settings: SiteSettings): SiteSettings {
  return { ...settings, notify_email: "", reply_email: "" };
}

export function toMixPackage(row: ServicePackageRow): MixPackage {
  return {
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
  };
}
