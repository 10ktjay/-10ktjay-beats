import { ALL_BOOK_PACKAGES, LICENSES } from "@/lib/catalog";
import { PRODUCER_CREDIT, PRODUCER_NAME, STUDIO_EMAIL } from "@/lib/brand";
import type { MixPackage } from "@/lib/types";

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
};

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

export type PromoRow = {
  id: string;
  code: string;
  label: string;
  percent_off: number | null;
  amount_off: number | null;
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
    "Shop leases the way a real beat store should feel — clear licenses, stems when you need them, and a cart that stays with you while the player keeps playing.",
  hero_cta: "Shop the catalog",
  newsletter_title: "Don't miss a drop",
  newsletter_body: "Get beat-drop alerts, VIP vault peeks, and early booking windows — no spam, just signal.",
  legal_entity: "10K UNDERGROUNDMIX",
  legal_dba: `p/k/a ${PRODUCER_NAME}`,
  notify_email: "toryg54@gmail.com",
  reply_email: STUDIO_EMAIL,
  terms_consent_copy: `I confirm I own or have cleared rights to any music, footage, logos, and likenesses submitted, and will credit “${PRODUCER_CREDIT}” where required.`,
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
    is_popular: Boolean(row.is_popular),
    is_active: row.is_active !== false,
    sort_order: Number(row.sort_order ?? 0),
  };
}

export function mergeSettings(raw: unknown): SiteSettings {
  const base = { ...DEFAULT_SITE_SETTINGS };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const record = raw as Record<string, unknown>;
  for (const key of Object.keys(base) as Array<keyof SiteSettings>) {
    const value = record[key];
    if (value == null) continue;
    if (typeof base[key] === "number") {
      const num = Number(value);
      if (Number.isFinite(num)) (base[key] as number) = num;
    } else if (typeof value === "string") {
      (base[key] as string) = value;
    }
  }
  return base;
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
  };
}
