import { BEATS, LICENSES } from "@/lib/catalog";
import type { MemberTier } from "@/lib/types";
import type { LicenseId } from "@/lib/types";

export type AccountTierId = "free" | "insider" | "vip";

export type LibraryItem = {
  id: string;
  beatId: string;
  title: string;
  license: string;
  addedAt: string;
  downloadsLeft: number;
  daysLeft: number;
  gradient: string;
};

export type OrderLine = {
  beatId?: string;
  title: string;
  licenseId: LicenseId;
  publishedAt?: string;
};

export type OrderRecord = {
  id: string;
  date: string;
  itemCount: number;
  total: number;
  items: string[];
  lines?: OrderLine[];
};

export type ReactSubmission = {
  id: string;
  trackTitle: string;
  submittedAt: string;
  consent: "public" | "private";
  status: "Queued" | "Live" | "Reviewed";
  feedback?: string;
};

export type MixBooking = {
  id: string;
  projectTitle: string;
  packageName: string;
  rush: boolean;
  payment: "deposit" | "full";
  status: "Awaiting Stems" | "In Progress" | "Revision" | "Delivered";
  notes?: string;
  editingNotes?: string;
  referenceUrl?: string;
  masterHref?: string;
};

export type HistoryKind = "order" | "download" | "submission" | "booking" | "account" | "contact";

export type HistoryEvent = {
  id: string;
  kind: HistoryKind;
  title: string;
  detail: string;
  at: string;
};

const night = BEATS[0];
const gold = BEATS[1];
const cold = BEATS[2];
const basic = LICENSES[0];
const premium = LICENSES[1];

export const MOCK_LIBRARY: LibraryItem[] = [
  {
    id: "lib-1",
    beatId: night.id,
    title: night.title,
    license: premium.name,
    addedAt: "2026-11-02",
    downloadsLeft: 8,
    daysLeft: 214,
    gradient: night.gradient,
  },
  {
    id: "lib-2",
    beatId: gold.id,
    title: gold.title,
    license: basic.name,
    addedAt: "2026-10-18",
    downloadsLeft: 3,
    daysLeft: 166,
    gradient: gold.gradient,
  },
  {
    id: "lib-3",
    beatId: cold.id,
    title: cold.title,
    license: premium.name,
    addedAt: "2026-09-04",
    downloadsLeft: 11,
    daysLeft: 98,
    gradient: cold.gradient,
  },
];

export const MOCK_ORDERS: OrderRecord[] = [
  {
    id: "#10K-88421",
    date: "2026-11-02",
    itemCount: 1,
    total: premium.price,
    items: [`${night.title} · ${premium.name}`],
    lines: [
      {
        beatId: night.id,
        title: night.title,
        licenseId: "premium",
        publishedAt: night.publishedAt,
      },
    ],
  },
  {
    id: "#10K-77104",
    date: "2026-10-18",
    itemCount: 1,
    total: basic.price,
    items: [`${gold.title} · ${basic.name}`],
    lines: [
      {
        beatId: gold.id,
        title: gold.title,
        licenseId: "basic",
        publishedAt: gold.publishedAt,
      },
    ],
  },
  {
    id: "#10K-65092",
    date: "2026-09-04",
    itemCount: 1,
    total: premium.price,
    items: [`${cold.title} · ${premium.name}`],
    lines: [
      {
        beatId: cold.id,
        title: cold.title,
        licenseId: "premium",
        publishedAt: cold.publishedAt,
      },
    ],
  },
];

export const MOCK_REACT_SUBMISSIONS: ReactSubmission[] = [
  {
    id: "rx-1",
    trackTitle: "Midnight Lease Demo",
    submittedAt: "2026-11-20",
    consent: "public",
    status: "Queued",
  },
  {
    id: "rx-2",
    trackTitle: "Trunk Psalm Cut",
    submittedAt: "2026-10-09",
    consent: "private",
    status: "Reviewed",
    feedback: "Hook lands. Tighten the pre-chorus vocal stack and leave more space for the 808.",
  },
  {
    id: "rx-3",
    trackTitle: "Lake Effect Verse",
    submittedAt: "2026-08-28",
    consent: "public",
    status: "Live",
  },
];

export const MOCK_MIX_BOOKINGS: MixBooking[] = [
  {
    id: "mx-1",
    projectTitle: "Violet Exit Mix",
    packageName: "Vocal Mix",
    rush: false,
    payment: "deposit",
    status: "In Progress",
    notes: "Keep the lead dry in the verse. Push the adlibs on the last hook.",
  },
  {
    id: "mx-2",
    projectTitle: "Boardwalk Stem Session",
    packageName: "Full Mix+Master",
    rush: true,
    payment: "full",
    status: "Awaiting Stems",
  },
  {
    id: "mx-3",
    projectTitle: "Quiet Money Master",
    packageName: "Mastering",
    rush: false,
    payment: "full",
    status: "Delivered",
    masterHref: "/audio/quiet-money.wav",
  },
];

export const MOCK_HISTORY: HistoryEvent[] = [
  {
    id: "h1",
    kind: "download",
    title: "Re-downloaded Night Shift",
    detail: "Premium Lease · WAV + Stems",
    at: "2026-12-12T14:22:00",
  },
  {
    id: "h2",
    kind: "submission",
    title: "Listen & React submitted",
    detail: "Midnight Lease Demo · Public / Map Pin · Queued",
    at: "2026-11-20T09:10:00",
  },
  {
    id: "h3",
    kind: "order",
    title: "Order #10K-88421 paid",
    detail: "Night Shift · Premium Lease · $129.99",
    at: "2026-11-02T18:44:00",
  },
  {
    id: "h4",
    kind: "booking",
    title: "Mix booking updated",
    detail: "Violet Exit Mix · In Progress",
    at: "2026-10-30T11:05:00",
  },
  {
    id: "h5",
    kind: "account",
    title: "Tier set to Free",
    detail: "Free account created for order tracking and downloads",
    at: "2026-10-01T08:00:00",
  },
  {
    id: "h6",
    kind: "contact",
    title: "Contact message sent",
    detail: "Subject: Mixing & Mastering",
    at: "2026-09-22T16:18:00",
  },
  {
    id: "h7",
    kind: "order",
    title: "Order #10K-77104 paid",
    detail: "Gold Hour · Basic Lease · $39.99",
    at: "2026-10-18T20:12:00",
  },
  {
    id: "h8",
    kind: "submission",
    title: "Private feedback ready",
    detail: "Trunk Psalm Cut · Reviewed",
    at: "2026-10-12T13:40:00",
  },
];

/** Site accounts stay free. Community tiers run on Patreon. */
export const ACCOUNT_TIERS: MemberTier[] = [
  {
    id: "free",
    name: "Free",
    price: 0,
    discordRole: "Member",
    tagline: "Orders, downloads, question tracking, and account settings.",
    perks: [
      "Your studio dashboard",
      "Download purchased beats and files",
      "Email and notification prefs",
    ],
  },
  {
    id: "insider",
    name: "Insider",
    price: 0,
    discordRole: "Insider",
    tagline: "Legacy site membership. Community tiers are on Patreon now.",
    perks: ["Legacy vault access on this site"],
  },
  {
    id: "vip",
    name: "VIP",
    price: 0,
    discordRole: "VIP",
    tagline: "Legacy site membership. Community tiers are on Patreon now.",
    perks: ["Legacy vault access on this site"],
  },
];

export const DAW_OPTIONS = [
  "Avid Pro Tools",
  "FL Studio",
  "Ableton Live",
  "Logic Pro",
  "Studio One",
  "Cubase",
  "Other",
] as const;

export type DawOption = (typeof DAW_OPTIONS)[number];

export type NotificationPrefs = {
  drops: boolean;
  orderUpdates: boolean;
  reactFeedback: boolean;
  mixStatus: boolean;
};

export const DEFAULT_NOTIFICATIONS: NotificationPrefs = {
  drops: true,
  orderUpdates: true,
  reactFeedback: true,
  mixStatus: true,
};

export function tierRank(id: AccountTierId) {
  if (id === "vip") return 2;
  if (id === "insider") return 1;
  return 0;
}

export function tierActionLabel(current: AccountTierId | null | undefined, target: AccountTierId) {
  if (!current) {
    if (target === "free") return "Create free account";
    return "Join Patreon Free";
  }
  if (current === target) return "Current Plan";
  if (tierRank(target) > tierRank(current)) return "Join Patreon Free";
  return "Switch";
}
