import { STUDIO_EMAIL, SUPPORT_EMAIL } from "@/lib/brand";
import {
  ALBUM_EXTRA_TRACK_FEE,
  EXTRA_REVISION_FEE,
  INTERMEDIATE_RUSH_FEE,
  QUEUE_SKIP_COPY,
  RUSH_TURNAROUND_COPY,
  SOCIALS,
  isMixMasterBundleId,
  mixMasterTurnaroundLabel,
  packageDueTodayCents,
  packageTurnaroundLabel,
} from "@/lib/catalog";
import { isEmail, isHttpUrl } from "@/lib/format";
import { INSTANT_MASTER_COMPLEMENT_COPY, INSTANT_MASTER_PRICE_USD } from "@/lib/instant-master-public";
import { applyPromoToUnitPrice, type AppliedPromo } from "@/lib/promo";
import type { MixPackage } from "@/lib/types";

export const DEPOSIT_POLICY =
  "All 50% deposits are strictly non-refundable under any circumstances (no refunds on cancellations, reschedules, or no-shows).";
export const BALANCE_POLICY =
  "Remaining 50% balance is due upon completion before final files are unlocked; final files are retained in R2 for 30 days after full payment.";
export const RETENTION_DAYS = 30;
export const RETENTION_NOTICE =
  "Final files are retained in R2 for 30 days after full payment. Download and back them up before then.";
export const PREVIEW_READY_COPY = "Preview Ready — Pay Remaining 50% to Unlock Final Files";
export const AGREEMENT_TITLE = "10K Underground Studio Service Agreement";
export const AGREEMENT_CHECKBOX = "I have read and agree to the 10K Underground Studio Service Agreement.";
export const MEETING_PENDING_COPY = "Your meeting link will be sent before the session.";

export const MEETING_PLATFORMS = ["Zoom", "Riverside", "Microsoft Teams", "Google Meet", "Phone", "Other"] as const;
export type MeetingPlatform = (typeof MEETING_PLATFORMS)[number];

export function isMeetingPlatform(value: unknown): value is MeetingPlatform {
  return typeof value === "string" && (MEETING_PLATFORMS as readonly string[]).includes(value);
}

export type ChecklistItem = { label: string; text: string };
export type StudioPolicy = { deposit: string; balance: string; retention: string };

export type AddonId = "ai-master" | "queue-skip" | "rush" | "extra-revision" | "album-extra-track";
export const ADDON_IDS: AddonId[] = ["ai-master", "queue-skip", "rush", "extra-revision", "album-extra-track"];

export type AddonConfig = {
  title: string;
  description: string;
  /** Dollars. For rush, null keeps each tier's own fee. */
  price: number | null;
  salePrice: number | null;
  /** Dollars on the SAVE badge. null = automatic, 0 = hidden. */
  saveBadge: number | null;
  popular: boolean;
  promoBadge: string;
  turnaround: string;
  revisions: string;
  visible: boolean;
};

export type PromoCallout = {
  enabled: boolean;
  text: string;
  title: string;
  ctaLabel: string;
  href: string;
  expiresAt: string;
};

export type PodcastSample = { id: string; title: string; beforeUrl: string; afterUrl: string };
export type SocialLink = { label: string; href: string };

export type StudioPublicConfig = {
  policy: StudioPolicy;
  addons: Record<AddonId, AddonConfig>;
  intros: { video: string; mix: string; aiMaster: string };
  checklists: { video: ChecklistItem[]; mix: ChecklistItem[] };
  announcement: PromoCallout;
  heroCallout: PromoCallout;
  podcastSamples: PodcastSample[];
  contactEmail: string;
  supportEmail: string;
  socials: SocialLink[];
};

export type StudioPrivateConfig = {
  ownerNotifyEmail: string;
  defaultMeetingLinks: Partial<Record<MeetingPlatform, string>>;
  allowAllCategoryPromos: boolean;
};

export type StudioConfig = StudioPublicConfig & StudioPrivateConfig;

const emptyCallout: PromoCallout = { enabled: false, text: "", title: "", ctaLabel: "", href: "", expiresAt: "" };

function addon(title: string, description: string, price: number | null, turnaround = "", revisions = ""): AddonConfig {
  return { title, description, price, salePrice: null, saveBadge: null, popular: false, promoBadge: "", turnaround, revisions, visible: true };
}

export const DEFAULT_MIX_CHECKLIST: ChecklistItem[] = [
  {
    label: "",
    text: "Export tracked-out stems or a stereo bounce as 24-bit WAV (48 kHz preferred) from Avid Pro Tools, FL Studio, Ableton Live, Logic Pro, Studio One, or Cubase.",
  },
  {
    label: "",
    text: "Name files clearly (Lead Vox, Adlibs, Kick, 808, etc.) and zip them (recommended), or share a Google Drive / Dropbox / WeTransfer link.",
  },
  {
    label: "",
    text: "Turnaround: Mastering Only 2–3 business days, Vocal Mix 3–5 business days, Full Mix Only and Full Mix + Master 5–7 business days, 3-Track / 5-Track bundles 7–14 business days, Full Album Mix & Master 3–4 weeks. Same-project 3-Track / 5-Track EP packs redeem within 30 days. Queue Skip is $30.00 and does not shorten the clock. Rush Turnaround is separate: +$50.00 on qualifying tiers. Full Album rush is +$350.00. Extra revision +$25.00. Packages include 2–3 revisions.",
  },
];

export const DEFAULT_VIDEO_CHECKLIST: ChecklistItem[] = [
  { label: "Footage", text: "Client-supplied footage required (no on-location shoot included). Share raw clips via Google Drive / Dropbox / WeTransfer." },
  { label: "Audio", text: "Include your finished mix or master as a WAV or high-bitrate MP3." },
  { label: "Direction", text: "Note timestamps to use, caption style, aspect ratio, and any logos or reference videos." },
];

export const DEFAULT_STUDIO_CONFIG: StudioConfig = {
  policy: { deposit: DEPOSIT_POLICY, balance: BALANCE_POLICY, retention: RETENTION_NOTICE },
  addons: {
    "ai-master": addon("Instant AI Master", INSTANT_MASTER_COMPLEMENT_COPY, INSTANT_MASTER_PRICE_USD),
    "queue-skip": addon("Queue Skip", QUEUE_SKIP_COPY, null),
    rush: addon("Rush Turnaround", RUSH_TURNAROUND_COPY, null),
    "extra-revision": addon("Extra revision", "", EXTRA_REVISION_FEE),
    "album-extra-track": addon(
      "Additional album track",
      "Per additional track beyond the 10 tracks included in the 10-Track Album Mix & Master package.",
      ALBUM_EXTRA_TRACK_FEE,
    ),
  },
  intros: { video: "", mix: "", aiMaster: "" },
  checklists: { video: DEFAULT_VIDEO_CHECKLIST, mix: DEFAULT_MIX_CHECKLIST },
  announcement: emptyCallout,
  heroCallout: emptyCallout,
  podcastSamples: [],
  contactEmail: STUDIO_EMAIL,
  supportEmail: SUPPORT_EMAIL,
  socials: SOCIALS.map((item) => ({ label: item.label, href: item.href })),
  ownerNotifyEmail: "",
  defaultMeetingLinks: {},
  allowAllCategoryPromos: false,
};

export const RUSH_DISPLAY_DEFAULT = INTERMEDIATE_RUSH_FEE;

type Raw = Record<string, unknown>;
const obj = (value: unknown): Raw => (value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {});
const str = (value: unknown, fallback: string, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : fallback);
const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);

function amount(value: unknown, fallback: number | null): number | null {
  if (value === null || value === "") return null;
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(Math.min(n, 100000) * 100) / 100;
}

/** Site-relative path or http(s) URL. */
export function safeLink(value: unknown) {
  const raw = typeof value === "string" ? value.trim().slice(0, 1000) : "";
  if (!raw) return "";
  if (raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("\\")) return raw;
  return isHttpUrl(raw) ? raw : "";
}

export function safeHttp(value: unknown) {
  const raw = typeof value === "string" ? value.trim().slice(0, 1000) : "";
  return raw && isHttpUrl(raw) ? raw : "";
}

function normalizeAddon(id: AddonId, raw: unknown): AddonConfig {
  const base = DEFAULT_STUDIO_CONFIG.addons[id];
  const r = obj(raw);
  let price = amount(r.price, base.price);
  if (id === "ai-master" && (price == null || price < 1)) price = base.price;
  if ((id === "extra-revision" || id === "album-extra-track") && price == null) price = base.price;
  if (id === "rush" && price != null && price <= 0) price = null;
  let salePrice = amount(r.salePrice, null);
  if (salePrice != null && price != null && salePrice >= price) salePrice = null;
  if (id === "ai-master" && salePrice != null && salePrice < 1) salePrice = null;
  if (id === "rush" && salePrice != null && salePrice <= 0) salePrice = null;
  return {
    title: str(r.title, base.title, 80) || base.title,
    description: str(r.description, base.description, 600),
    price,
    salePrice,
    saveBadge: amount(r.saveBadge, null),
    popular: bool(r.popular, false),
    promoBadge: str(r.promoBadge, "", 30),
    turnaround: str(r.turnaround, base.turnaround, 80),
    revisions: str(r.revisions, base.revisions, 80),
    visible: bool(r.visible, true),
  };
}

function normalizeChecklist(raw: unknown, fallback: ChecklistItem[]): ChecklistItem[] {
  if (!Array.isArray(raw)) return fallback;
  return raw
    .slice(0, 12)
    .map((item) => ({ label: str(obj(item).label, "", 60), text: str(obj(item).text, "", 800) }))
    .filter((item) => item.text);
}

function normalizeCallout(raw: unknown): PromoCallout {
  const r = obj(raw);
  const expires = str(r.expiresAt, "", 40);
  return {
    enabled: bool(r.enabled, false),
    title: str(r.title, "", 100),
    text: str(r.text, "", 300),
    ctaLabel: str(r.ctaLabel, "", 40),
    href: safeLink(r.href),
    expiresAt: expires && Number.isFinite(Date.parse(expires)) ? new Date(expires).toISOString() : "",
  };
}

export function normalizeStudioConfig(raw: unknown): StudioConfig {
  const r = obj(raw);
  const d = DEFAULT_STUDIO_CONFIG;
  const policy = obj(r.policy);
  const addons = obj(r.addons);
  const intros = obj(r.intros);
  const checklists = obj(r.checklists);
  const links = obj(r.defaultMeetingLinks);
  const contact = str(r.contactEmail, d.contactEmail, 200);
  const support = str(r.supportEmail, d.supportEmail, 200);
  const owner = str(r.ownerNotifyEmail, "", 200);
  const defaultMeetingLinks: StudioPrivateConfig["defaultMeetingLinks"] = {};
  for (const platform of MEETING_PLATFORMS) {
    const link = safeHttp(links[platform]);
    if (link) defaultMeetingLinks[platform] = link;
  }
  return {
    policy: {
      deposit: str(policy.deposit, d.policy.deposit, 600) || d.policy.deposit,
      balance: str(policy.balance, d.policy.balance, 600) || d.policy.balance,
      retention: str(policy.retention, d.policy.retention, 600) || d.policy.retention,
    },
    addons: {
      "ai-master": normalizeAddon("ai-master", addons["ai-master"]),
      "queue-skip": normalizeAddon("queue-skip", addons["queue-skip"]),
      rush: normalizeAddon("rush", addons.rush),
      "extra-revision": normalizeAddon("extra-revision", addons["extra-revision"]),
      "album-extra-track": normalizeAddon("album-extra-track", addons["album-extra-track"]),
    },
    intros: {
      video: str(intros.video, "", 500),
      mix: str(intros.mix, "", 500),
      aiMaster: str(intros.aiMaster, "", 500),
    },
    checklists: {
      video: normalizeChecklist(checklists.video, d.checklists.video),
      mix: normalizeChecklist(checklists.mix, d.checklists.mix),
    },
    announcement: normalizeCallout(r.announcement),
    heroCallout: normalizeCallout(r.heroCallout),
    podcastSamples: Array.isArray(r.podcastSamples)
      ? r.podcastSamples
          .slice(0, 8)
          .map((item, index) => {
            const s = obj(item);
            return {
              id: str(s.id, "", 40) || `sample-${index + 1}`,
              title: str(s.title, "", 100),
              beforeUrl: safeLink(s.beforeUrl),
              afterUrl: safeLink(s.afterUrl),
            };
          })
          .filter((item) => item.beforeUrl || item.afterUrl)
      : [],
    contactEmail: isEmail(contact) ? contact : d.contactEmail,
    supportEmail: isEmail(support) ? support : d.supportEmail,
    socials: Array.isArray(r.socials)
      ? r.socials
          .slice(0, 14)
          .map((item) => ({ label: str(obj(item).label, "", 40), href: safeHttp(obj(item).href) }))
          .filter((item) => item.label && item.href)
      : d.socials,
    ownerNotifyEmail: isEmail(owner) ? owner : "",
    defaultMeetingLinks,
    allowAllCategoryPromos: bool(r.allowAllCategoryPromos, false),
  };
}

export function calloutLive(callout: PromoCallout, now: number) {
  if (!callout.enabled || !(callout.text || callout.title)) return false;
  return !callout.expiresAt || Date.parse(callout.expiresAt) > now;
}

export function publicStudioConfig(config: StudioConfig, now: number): StudioPublicConfig {
  return {
    policy: config.policy,
    addons: config.addons,
    intros: config.intros,
    checklists: config.checklists,
    announcement: calloutLive(config.announcement, now) ? config.announcement : emptyCallout,
    heroCallout: calloutLive(config.heroCallout, now) ? config.heroCallout : emptyCallout,
    podcastSamples: config.podcastSamples,
    contactEmail: config.contactEmail,
    supportEmail: config.supportEmail,
    socials: config.socials,
  };
}

export function addonPrice(item: AddonConfig, fallback = 0) {
  const regular = item.price ?? fallback;
  return item.salePrice != null && item.salePrice < regular ? item.salePrice : regular;
}

/** Rush fee for one tier after the global Rush add-on settings. Tiers without rush stay at 0. */
export function effectiveRushFee(tierFee: number, rush: AddonConfig) {
  if (!rush.visible) return 0;
  if (tierFee <= 0) return tierFee;
  return addonPrice(rush, tierFee);
}

export function addonSaveAmount(item: AddonConfig, regular = item.price ?? 0, current = addonPrice(item, regular)) {
  if (item.saveBadge != null) return item.saveBadge > 0 ? item.saveBadge : null;
  const save = Math.round((regular - current) * 100) / 100;
  return save > 0 ? save : null;
}

export function serviceTurnaround(pkg: MixPackage) {
  if (pkg.turnaroundLabel) return pkg.turnaroundLabel;
  return pkg.category === "mix" ? mixMasterTurnaroundLabel(pkg) : packageTurnaroundLabel(pkg);
}

const WORDS: Record<string, string> = { one: "1", two: "2", three: "3" };

/** Included revisions read from the package copy when the owner has not set a label. */
export function defaultRevisionsLabel(pkg: Pick<MixPackage, "id" | "category" | "includes">) {
  for (const line of pkg.includes ?? []) {
    const match = /(\d+(?:\s*[–-]\s*\d+)?|one|two|three)\s+revision/i.exec(line);
    if (match) {
      const count = WORDS[match[1].toLowerCase()] ?? match[1].replace(/\s*-\s*/, "–");
      return `${count} ${count === "1" ? "revision" : "revisions"}`;
    }
  }
  if (pkg.id === "queue-skip") return "";
  if (pkg.category === "mix" || isMixMasterBundleId(pkg.id)) return "2–3 revisions";
  return "";
}

export function serviceRevisions(pkg: MixPackage) {
  return pkg.revisionsLabel || defaultRevisionsLabel(pkg);
}

/** Highest included revision count in a label such as "2–3 revisions". */
export function revisionsCount(label: string) {
  const numbers = (label.match(/\d+/g) ?? []).map(Number);
  return numbers.length ? Math.max(...numbers) : 0;
}

/** Promo discount on the base package price, in cents. Add-ons are charged at full price. */
export function bookingDiscountCents(baseCents: number, promo: AppliedPromo | null) {
  if (!promo || baseCents <= 0) return 0;
  const after = Math.round(applyPromoToUnitPrice(baseCents / 100, promo) * 100);
  return Math.min(baseCents, Math.max(0, baseCents - after));
}

export function formatTimestamp(seconds: number) {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function parseTimestamp(value: string): number | null {
  const parts = value.trim().split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d{1,3}$/.test(p))) return null;
  const nums = parts.map(Number);
  const [h, m, s] = nums.length === 3 ? nums : [0, nums[0], nums[1]];
  if (s > 59 || (nums.length === 3 && m > 59)) return null;
  return h * 3600 + m * 60 + s;
}

export function validSignature(value: unknown) {
  const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (name.length < 3 || name.length > 120) return "";
  const words = name.split(" ").filter((word) => /\p{L}/u.test(word));
  return words.length >= 2 ? name : "";
}

/** Totals shared by the booking form and checkout. */
export function bookingTotals(input: { subtotalCents: number; baseCents: number; promo: AppliedPromo | null; payment: "deposit" | "full" }) {
  const discountCents = Math.min(input.subtotalCents, bookingDiscountCents(input.baseCents, input.promo));
  const totalCents = input.subtotalCents - discountCents;
  const dueCents = packageDueTodayCents(totalCents, input.payment);
  // Stripe cannot charge under $0.50, so a token amount is waived.
  const waived = dueCents < 50;
  return { discountCents, totalCents, dueCents, balanceCents: waived ? 0 : totalCents - dueCents, waived };
}

export function extraRevisionPrice(config: Pick<StudioPublicConfig, "addons">) {
  const item = config.addons["extra-revision"];
  return item.visible ? addonPrice(item) : null;
}

export function albumExtraTrackPrice(config: Pick<StudioPublicConfig, "addons">) {
  const item = config.addons["album-extra-track"];
  return item?.visible === false ? ALBUM_EXTRA_TRACK_FEE : addonPrice(item ?? DEFAULT_STUDIO_CONFIG.addons["album-extra-track"], ALBUM_EXTRA_TRACK_FEE);
}

/** Owner SAVE override wins over the computed amount. */
export function saveBadgeAmount(override: number | null | undefined, computed: number | null) {
  if (override != null) return override > 0 ? override : null;
  return computed && computed > 0 ? computed : null;
}
