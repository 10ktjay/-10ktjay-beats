import { EXTRA_REVISION_FEE, packageDueTodayCents } from "@/lib/catalog";
import type { MixPackage } from "@/lib/types";

/** Podcast Editing catalog. Supabase `podcast_tiers` / `podcast_settings` are the live source of truth. */

export type PodcastGroup = "video" | "audio" | "bundle";
export type PodcastSavingsMode = "auto" | "custom" | "off";

export type PodcastTier = {
  id: string;
  group: PodcastGroup;
  /** Episode length bucket. Pairs a bundle with its video and audio tiers. */
  minutes: number;
  title: string;
  /** One included item per line. */
  description: string;
  price: number;
  days: number;
  daysMax: number;
  revisions: number;
  rush: number;
  rushEnabled: boolean;
  queueSkipEnabled: boolean;
  popular: boolean;
  savingsMode: PodcastSavingsMode;
  savingsCustom: number;
  active: boolean;
  sortOrder: number;
  /** Sale price in dollars. On priced tiers `price` is the charged amount and `regularPrice` the list price. */
  salePrice?: number | null;
  regularPrice?: number;
  hideSaveBadge?: boolean;
  promoBadge?: string;
  turnaroundLabel?: string;
  revisionsLabel?: string;
};

export type PodcastChecklistItem = { label: string; text: string };

export type PodcastSettings = {
  intro: string;
  checklist: PodcastChecklistItem[];
  queueSkipEnabled: boolean;
  rushEnabled: boolean;
};

export type PodcastCatalog = { tiers: PodcastTier[]; settings: PodcastSettings };

export type PublicPodcastTier = PodcastTier & {
  /** Dollars shown on the SAVE badge, or null when hidden. */
  savings: number | null;
  /** Video + audio bought separately, for bundles. */
  compareAt: number | null;
};

export type PublicPodcastCatalog = {
  tiers: PublicPodcastTier[];
  settings: PodcastSettings;
  queueSkipFee: number;
  /** null hides the extra revision add-on. */
  extraRevisionFee?: number | null;
};

export const PODCAST_GROUPS: Array<{
  id: PodcastGroup;
  heading: string;
  note: string;
  bookingPrefix: string;
  shortLabel: string;
}> = [
  {
    id: "video",
    heading: "Podcast Video Editing Only",
    note: "Client footage — no shoot included.",
    bookingPrefix: "Podcast Video Editing",
    shortLabel: "Video only",
  },
  {
    id: "audio",
    heading: "Podcast Audio Cleanup & Mastering Only",
    note: "",
    bookingPrefix: "Podcast Audio Cleanup & Mastering",
    shortLabel: "Audio only",
  },
  {
    id: "bundle",
    heading: "Podcast Audio + Video Bundles",
    note: "",
    bookingPrefix: "Podcast Audio + Video Bundle",
    shortLabel: "Audio + video bundle",
  },
];

export function podcastGroup(group: PodcastGroup) {
  return PODCAST_GROUPS.find((item) => item.id === group) ?? PODCAST_GROUPS[0];
}

export function isPodcastPackageId(id: string | null | undefined) {
  return typeof id === "string" && id.startsWith("podcast-");
}

export function podcastGroupFromId(id: string | null | undefined): PodcastGroup | null {
  const match = /^podcast-(video|audio|bundle)-/.exec(id ?? "");
  return match ? (match[1] as PodcastGroup) : null;
}

const AUDIO_FEATURES = [
  "Noise, hum, and click removal",
  "Dialogue leveling",
  "EQ and de-essing",
  "Loudness mastering",
].join("\n");

function bundleFeatures(video: string) {
  return [video, "Noise, hum, and click removal", "Dialogue leveling, EQ, and de-essing", "Loudness mastering"].join(
    "\n",
  );
}

function tier(
  group: PodcastGroup,
  minutes: number,
  title: string,
  price: number,
  rush: number,
  description: string,
  sortOrder: number,
): PodcastTier {
  return {
    id: `podcast-${group}-${minutes}`,
    group,
    minutes,
    title,
    description,
    price,
    days: 5,
    daysMax: 10,
    revisions: minutes === 90 ? 2 : 1,
    rush,
    rushEnabled: true,
    queueSkipEnabled: true,
    popular: group === "bundle" && minutes === 60,
    savingsMode: group === "bundle" ? "auto" : "off",
    savingsCustom: 0,
    active: true,
    sortOrder,
  };
}

/** Seed values. Keep in sync with supabase/migrations/20270115_podcast_editing.sql. */
export const DEFAULT_PODCAST_TIERS: PodcastTier[] = [
  tier("video", 30, "Up to 30 min", 125, 30, "Cuts\nDead-air cleanup\nAudio sync", 0),
  tier("video", 60, "Up to 60 min", 200, 50, "Single or multi-cam sync\nCuts\nAudio sync", 1),
  tier("video", 90, "Up to 90 min / Multicam", 300, 70, "Multicam sync\nCuts\nAudio sync", 2),
  tier("audio", 30, "Up to 30 min", 60, 15, AUDIO_FEATURES, 3),
  tier("audio", 60, "Up to 60 min", 100, 30, AUDIO_FEATURES, 4),
  tier("audio", 90, "Up to 90 min / Multitrack", 150, 40, AUDIO_FEATURES, 5),
  tier("bundle", 30, "Up to 30 min", 165, 40, bundleFeatures("Video cuts, dead-air cleanup, and audio sync"), 6),
  tier("bundle", 60, "Up to 60 min", 270, 70, bundleFeatures("Single or multi-cam sync, cuts, and audio sync"), 7),
  tier("bundle", 90, "Up to 90 min", 405, 100, bundleFeatures("Multicam sync, cuts, and audio sync"), 8),
];

export const DEFAULT_PODCAST_SETTINGS: PodcastSettings = {
  intro:
    "Book video editing only, audio cleanup only, or bundle both to save — client footage required for video (no shoot included).",
  checklist: [
    {
      label: "Audio",
      text: "Export WAV or high-bitrate MP3 (48 kHz preferred); name files clearly (Host, Guest, Mic 1, etc.) and zip them (recommended), or share a Google Drive / Dropbox / WeTransfer link.",
    },
    {
      label: "Video",
      text: "Client-supplied footage required (no on-location shoot included); share raw camera files and any separate audio tracks via Google Drive / Dropbox / WeTransfer.",
    },
    {
      label: "Turnaround & Revisions",
      text: "Up to 5–10 business days across all Podcast Editing tiers (audio-only, video-only, and bundles). Extra revisions +$25.00.",
    },
    {
      label: "Queue Skip vs. Rush",
      text: "Queue Skip ($30.00) moves files to the front of the intake queue only and does not shorten the turnaround clock on its own. Rush Turnaround is a separate add-on; select both for front-of-line intake and faster delivery.",
    },
  ],
  queueSkipEnabled: true,
  rushEnabled: true,
};

export const DEFAULT_PODCAST_CATALOG: PodcastCatalog = {
  tiers: DEFAULT_PODCAST_TIERS,
  settings: DEFAULT_PODCAST_SETTINGS,
};

export const PODCAST_FAQ = {
  question: "How does Podcast Editing work?",
  answer:
    "Flat rates for up to 30 / 60 / 90 min: video only $125 / $200 / $300, audio cleanup & mastering only $60 / $100 / $150, or both bundled for $165 / $270 / $405. Video needs your own footage (no shoot included). Send WAV audio, zipped, or a Drive / Dropbox / WeTransfer link. Turnaround is up to 5–10 business days on every tier. Book with a 50% deposit or pay in full. All 50% deposits are strictly non-refundable under any circumstances (no refunds on cancellations, reschedules, or no-shows). Remaining 50% balance is due upon completion before final files are unlocked; final files are retained in R2 for 30 days after full payment. Queue Skip ($30) only moves you up the intake queue; Rush Turnaround is a separate add-on for faster delivery. Confused before you book? Use Contact.",
};

export function toCents(dollars: number) {
  return Math.round((Number(dollars) || 0) * 100);
}

export function podcastFeatures(description: string) {
  return description
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function podcastTurnaroundLabel(item: { days: number; daysMax?: number | null; turnaroundLabel?: string }) {
  if (item.turnaroundLabel) return item.turnaroundLabel;
  if (item.daysMax != null && item.daysMax > item.days) return `Up to ${item.days}–${item.daysMax} business days`;
  return `${item.days} business ${item.days === 1 ? "day" : "days"}`;
}

export function podcastRevisionsLabel(count: number) {
  if (count <= 0) return "No revisions included";
  return `${count} ${count === 1 ? "revision" : "revisions"}`;
}

/** Name used in the form, bookings, Stripe, emails, and invoices. */
export function podcastBookingName(item: Pick<PodcastTier, "group" | "title">) {
  return `${podcastGroup(item.group).bookingPrefix} · ${item.title}`;
}

export function podcastSavingsLabel(amount: number) {
  const cents = toCents(amount);
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/** Video + audio list price for the same length, in cents. */
export function podcastCompareAtCents(item: PodcastTier, tiers: PodcastTier[]) {
  if (item.group !== "bundle") return null;
  const video = tiers.find((row) => row.group === "video" && row.minutes === item.minutes);
  const audio = tiers.find((row) => row.group === "audio" && row.minutes === item.minutes);
  if (!video || !audio) return null;
  return toCents(video.price) + toCents(audio.price);
}

export function podcastAutoSavingsCents(item: PodcastTier, tiers: PodcastTier[]) {
  const compareAt = podcastCompareAtCents(item, tiers);
  if (compareAt == null) return 0;
  return Math.max(0, compareAt - toCents(item.price));
}

export function podcastSavingsCents(item: PodcastTier, tiers: PodcastTier[]) {
  if (item.savingsMode === "off") return 0;
  if (item.savingsMode === "custom") return Math.max(0, toCents(item.savingsCustom));
  return podcastAutoSavingsCents(item, tiers);
}

export function podcastAllowsRush(item: PodcastTier, settings: PodcastSettings) {
  return settings.rushEnabled && item.rushEnabled && toCents(item.rush) > 0;
}

export function podcastAllowsQueueSkip(item: PodcastTier, settings: PodcastSettings) {
  return settings.queueSkipEnabled && item.queueSkipEnabled;
}

/** Apply sale prices so savings, quotes, and checkout all use the charged amount. */
export function pricedPodcastCatalog(catalog: PodcastCatalog, rushFee: (fee: number) => number = (fee) => fee): PodcastCatalog {
  return {
    ...catalog,
    tiers: catalog.tiers.map((item) => {
      const onSale = item.salePrice != null && toCents(item.salePrice) >= 100 && toCents(item.salePrice) < toCents(item.price);
      const rush = item.rush > 0 ? rushFee(item.rush) : item.rush;
      return {
        ...item,
        rush,
        ...(onSale ? { price: item.salePrice as number, regularPrice: item.price } : {}),
      };
    }),
  };
}

/** Savings are computed from every tier before hidden ones are dropped. */
export function publicPodcastCatalog(
  catalog: PodcastCatalog,
  queueSkipFee: number,
  extraRevisionFee: number | null = EXTRA_REVISION_FEE,
): PublicPodcastCatalog {
  return {
    settings: catalog.settings,
    queueSkipFee,
    extraRevisionFee,
    tiers: catalog.tiers
      .filter((item) => item.active)
      .map((item) => {
        const savings = podcastSavingsCents(item, catalog.tiers);
        const compareAt = podcastCompareAtCents(item, catalog.tiers);
        return {
          ...item,
          savings: savings > 0 ? savings / 100 : null,
          compareAt: compareAt != null ? compareAt / 100 : null,
        };
      }),
  };
}

/** One quote function for the booking form and the server checkout. */
export function quotePodcastBooking(input: {
  tier: PodcastTier;
  settings: PodcastSettings;
  queueSkipFee: number;
  rush: boolean;
  queueSkip: boolean;
  extraRevision: boolean;
  payment: "deposit" | "full";
  extraRevisionFee?: number | null;
}) {
  const rush = input.rush && podcastAllowsRush(input.tier, input.settings);
  const queueSkip = input.queueSkip && podcastAllowsQueueSkip(input.tier, input.settings);
  const baseCents = toCents(input.tier.price);
  const rushCents = rush ? toCents(input.tier.rush) : 0;
  const queueSkipCents = queueSkip ? Math.max(0, toCents(input.queueSkipFee)) : 0;
  const extraRevisionCents = input.extraRevision && input.extraRevisionFee !== null ? toCents(input.extraRevisionFee ?? EXTRA_REVISION_FEE) : 0;
  const totalCents = baseCents + rushCents + queueSkipCents + extraRevisionCents;
  return {
    rush,
    queueSkip,
    baseCents,
    rushCents,
    queueSkipCents,
    extraRevisionCents,
    totalCents,
    dueTodayCents: packageDueTodayCents(totalCents, input.payment),
  };
}

/** Adapter for the shared booking email helpers. */
export function podcastToMixPackage(item: PodcastTier): MixPackage {
  return {
    id: item.id,
    category: item.group === "audio" ? "mix" : item.group,
    name: podcastBookingName(item),
    price: item.price,
    days: item.days,
    daysMax: item.daysMax,
    rush: item.rush,
    summary: "",
    includes: podcastFeatures(item.description),
    ...(item.turnaroundLabel ? { turnaroundLabel: item.turnaroundLabel } : {}),
  };
}

export type PodcastBookingSummary = {
  groupLabel: string;
  paymentStatus: string;
  paid: boolean;
  balanceDue: string | null;
  filesUrl: string | null;
  filesLabel: string | null;
  extraLink: string | null;
  addons: string[];
  turnaround: string | null;
  revisions: string | null;
  desiredDate: string | null;
};
