import type {
  Beat,
  BeatSection,
  LicenseId,
  LicenseTerms,
  MapArtist,
  MixPackage,
  SocialPlatform,
  VaultFile,
} from "@/lib/types";
export { STUDIO_EMAIL, BRAND_NAME, BRAND_SHORT, PRODUCER_CREDIT, PRODUCER_NAME } from "@/lib/brand";
import { PRODUCER_CREDIT } from "@/lib/brand";
import { DISCORD_INVITE_URL, PATREON_URL } from "@/lib/community";
import { MUSIC_GENRES } from "@/lib/community-options";

export const SOCIALS = [
  { label: "Patreon Free", href: PATREON_URL },
  { label: "Discord", href: DISCORD_INVITE_URL },
  { label: "YouTube", href: "https://youtube.com/@10k_tjay?si=KH7nqkiaMXoo3XVe" },
  {
    label: "Instagram",
    href: "https://www.instagram.com/10k_tjay?jplx=NWI2aGplM2wzbm9o&utm_source=qr",
  },
  { label: "TikTok", href: "https://www.tiktok.com/@10k_tjay?_r=1&_t=ZP-9CJdGiYPEVC" },
  { label: "X", href: "https://x.com/10k_tjay?s=11&t=dt31eKggU9B8LVW0TlpqCA" },
  {
    label: "Facebook",
    href: "https://www.facebook.com/share/1EXxKPYCMC/?mibextid=wwXIfr",
  },
] as const;

export const NAV = [
  { href: "/book", label: "Book Me" },
  { href: "/react", label: "Reactions", pulse: true },
  { href: "/vault", label: "Vault" },
  { href: "/merch", label: "Merch" },
  { href: "/members", label: "Community" },
  { href: "/contact", label: "Contact" },
] as const;

export const SECTIONS: BeatSection[] = [
  { id: "intro", label: "Intro", start: 0, end: 3.5 },
  { id: "hook", label: "Hook", start: 3.5, end: 8 },
  { id: "verse", label: "Verse", start: 8, end: 11.85 },
];

export const BEATS: Beat[] = [
  {
    id: "night-shift",
    title: "Night Shift",
    style: "Dark Trap",
    genre: "Trap",
    mood: "Dark",
    bpm: 140,
    key: "F#m",
    tags: ["808", "piano", "night"],
    audio: "/audio/night-shift.wav",
    gradient: "linear-gradient(145deg, #1a0a0c 0%, #881337 55%, #ff3b5c 140%)",
    publishedAt: "2026-01-12",
  },
  {
    id: "gold-hour",
    title: "Gold Hour",
    style: "Melodic R&B",
    genre: "R&B",
    mood: "Melodic",
    bpm: 92,
    key: "Abm",
    tags: ["chords", "smooth", "keys"],
    audio: "/audio/gold-hour.wav",
    gradient: "linear-gradient(160deg, #2a1218 0%, #9a4d3a 50%, #ff3b5c 130%)",
    publishedAt: "2026-02-03",
  },
  {
    id: "cold-block",
    title: "Cold Block",
    style: "UK Drill",
    genre: "Drill",
    mood: "Aggressive",
    bpm: 142,
    key: "Cm",
    tags: ["slide", "drill", "dark"],
    audio: "/audio/cold-block.wav",
    gradient: "linear-gradient(150deg, #0e141c 0%, #243044 60%, #8ea2b8 140%)",
    publishedAt: "2026-02-28",
  },
  {
    id: "velvet-room",
    title: "Velvet Room",
    style: "Soulful Boom Bap",
    genre: "Hip-Hop",
    mood: "Soulful",
    bpm: 88,
    key: "Am",
    tags: ["sample", "dust", "soul"],
    audio: "/audio/velvet-room.wav",
    gradient: "linear-gradient(155deg, #1c1014 0%, #6b2d3c 55%, #e8b4a2 140%)",
    publishedAt: "2026-03-18",
  },
  {
    id: "red-alert",
    title: "Red Alert",
    style: "Rage",
    genre: "Hip-Hop",
    mood: "Aggressive",
    bpm: 156,
    key: "Dm",
    tags: ["rage", "synth", "energy"],
    audio: "/audio/red-alert.wav",
    gradient: "linear-gradient(145deg, #1a0a0c 0%, #8f1d2c 50%, #ff3b5c 130%)",
    publishedAt: "2026-04-09",
  },
  {
    id: "sun-circuit",
    title: "Sun Circuit",
    style: "Afrobeat",
    genre: "Afrobeats",
    mood: "Bouncy",
    bpm: 108,
    key: "Gm",
    tags: ["percussion", "sun", "groove"],
    audio: "/audio/sun-circuit.wav",
    gradient: "linear-gradient(150deg, #102018 0%, #1f7a4d 48%, #ff3b5c 125%)",
    publishedAt: "2026-05-22",
  },
  {
    id: "quiet-money",
    title: "Quiet Money",
    style: "Lo-Fi",
    genre: "Lo-Fi",
    mood: "Chill",
    bpm: 84,
    key: "Em",
    tags: ["dust", "tape", "calm"],
    audio: "/audio/quiet-money.wav",
    gradient: "linear-gradient(160deg, #14160f 0%, #3d4a32 55%, #c2b48a 140%)",
    publishedAt: "2026-06-14",
  },
  {
    id: "boardwalk",
    title: "Boardwalk",
    style: "Jersey Club",
    genre: "Electronic/EDM",
    mood: "Bouncy",
    bpm: 132,
    key: "Fm",
    tags: ["club", "bounce", "drums"],
    audio: "/audio/boardwalk.wav",
    gradient: "linear-gradient(145deg, #160818 0%, #7a2e78 50%, #ff3b5c 130%)",
    publishedAt: "2026-07-08",
  },
  {
    id: "glass-heart",
    title: "Glass Heart",
    style: "Pop",
    genre: "Pop",
    mood: "Emotional",
    bpm: 120,
    key: "C",
    tags: ["topline", "bright", "pop"],
    audio: "/audio/glass-heart.wav",
    gradient: "linear-gradient(155deg, #101820 0%, #3d6d86 52%, #f2d2b3 135%)",
    publishedAt: "2026-08-19",
  },
  {
    id: "after-hours",
    title: "After Hours",
    style: "Pluggnb",
    genre: "Trap",
    mood: "Dark",
    bpm: 148,
    key: "Bbm",
    tags: ["bells", "space", "plugg"],
    audio: "/audio/after-hours.wav",
    gradient: "linear-gradient(150deg, #120818 0%, #4c2d73 55%, #ff3b5c 135%)",
    publishedAt: "2026-09-30",
  },
];

export const GENRES: string[] = [...MUSIC_GENRES];
export const MOODS = [...new Set(BEATS.map((beat) => beat.mood))];
export const KEYS = [...new Set(BEATS.map((beat) => beat.key))];

export const BPM_RANGES = [
  { id: "under-100", label: "Under 100", min: 0, max: 99 },
  { id: "100-129", label: "100–129", min: 100, max: 129 },
  { id: "130-149", label: "130–149", min: 130, max: 149 },
  { id: "150-plus", label: "150+", min: 150, max: 400 },
] as const;

/** Fallback lease defaults (Upload Center + sheet). Do not overwrite per-beat rows. */
export const DEFAULT_LICENSE_PRICES = {
  basic: 39.99,
  premium: 129.99,
  exclusive: 750,
} as const;

/** Intermediate Studio add-ons on /book. */
export const INTERMEDIATE_RUSH_FEE = 50;
export const EXTRA_REVISION_FEE = 25;
export const QUEUE_SKIP_FEE = 30;

/** Mix packages that book without stem uploads (reference / notes only). */
export const STEMLESS_BOOK_PACKAGE_IDS = new Set(["queue-skip", "full-review"]);

export const LICENSES: Array<{
  id: LicenseId;
  name: string;
  detail: string;
  price: number;
  blurb: string;
  specs: Array<{ label: string; value: string }>;
  terms: LicenseTerms;
}> = [
  {
    id: "basic",
    name: "Basic Lease",
    detail: "MP3",
    price: DEFAULT_LICENSE_PRICES.basic,
    blurb: "Untagged MP3 for one song, with a smaller release cap.",
    specs: [
      { label: "Streams", value: "50,000" },
      { label: "Downloads / sales", value: "2,000" },
      { label: "Videos", value: "1" },
      { label: "Commercial / sync", value: "Not included" },
      { label: "Files", value: "MP3" },
    ],
    terms: {
      advance: `$${DEFAULT_LICENSE_PRICES.basic.toFixed(2)} lease fee (non-exclusive)`,
      masterRoyalty: "0% of master points on non-exclusive leases (producer retains the instrumental master)",
      publishingSplit: "50% writer’s share to 10KTJay / 50% to artist (adjustable for co-producers)",
      credit: PRODUCER_CREDIT,
    },
  },
  {
    id: "premium",
    name: "Premium Lease",
    detail: "WAV + Stems",
    price: DEFAULT_LICENSE_PRICES.premium,
    blurb: "24-bit WAV, tracked stems for Pro Tools and other DAWs, and room for a wider release.",
    specs: [
      { label: "Streams", value: "500,000" },
      { label: "Downloads / sales", value: "10,000" },
      { label: "Videos", value: "2" },
      { label: "Commercial / sync", value: "One commercial release of that song; sync by request" },
      { label: "Files", value: "24-bit WAV + Stems" },
    ],
    terms: {
      advance: `$${DEFAULT_LICENSE_PRICES.premium.toFixed(2)} lease fee (non-exclusive)`,
      masterRoyalty: "0% of master points on non-exclusive leases (producer retains the instrumental master)",
      publishingSplit: "50% writer’s share to 10KTJay / 50% to artist (adjustable for co-producers)",
      credit: PRODUCER_CREDIT,
    },
  },
  {
    id: "exclusive",
    name: "Exclusive Rights",
    detail: "Exclusive license",
    price: DEFAULT_LICENSE_PRICES.exclusive,
    blurb:
      "The beat leaves the store under an exclusive instrumental license. Outright copyright buyouts are not the default — request custom paper when a label needs it.",
    specs: [
      { label: "Streams", value: "Unlimited" },
      { label: "Downloads / sales", value: "Unlimited" },
      { label: "Videos", value: "Unlimited" },
      { label: "Commercial / sync", value: "Unlimited for the licensed song; sync/LOD by request" },
      { label: "Files", value: "24-bit WAV + Stems + Exclusive" },
    ],
    terms: {
      advance: `$${DEFAULT_LICENSE_PRICES.exclusive} exclusive license fee (buyout not default)`,
      masterRoyalty: "Custom negotiated points or share of net receipts — not an automatic buyout",
      publishingSplit: "50% writer’s share to 10KTJay / 50% to artist unless a signed agreement says otherwise",
      credit: PRODUCER_CREDIT,
    },
  },
];

const MIX_BUNDLE_NOTE = "Same project — redeem within 30 days.";

/** Individual mixed stems, priced per track on eligible mix packages. */
export const MIXED_STEMS_FEE_PER_TRACK = 35;
export const MIXED_STEMS_ADDON_NOTE = "Individual mixed stems available as a paid add-on.";
export const ALBUM_INCLUDED_TRACKS = 10;
export const ALBUM_EXTRA_TRACK_FEE = 200;
export const ALBUM_MIXED_STEMS_MIN_TRACKS = ALBUM_INCLUDED_TRACKS;
export const ALBUM_MIXED_STEMS_MAX_TRACKS = 40;

const MIXED_STEMS_PARENT_IDS = new Set(["vocal", "full-mix", "stem", "album"]);

function mixIncluded(lines: {
  send: string;
  delivery: string;
  revisions?: string;
  turnaround: string;
}): string[] {
  return [
    `What to send: ${lines.send}`,
    `Delivery ZIP via email: ${lines.delivery}`,
    `Revisions: ${lines.revisions ?? "2–3 revisions per track."}`,
    `Turnaround: ${lines.turnaround}`,
  ];
}

/** Book Me Mix & Master card order. Keep stable ids for bookings / Stripe. */
export const MIX_MASTER_CARD_IDS = ["stereo", "vocal", "full-mix", "stem", "album"] as const;

const MIX_BUNDLE_PARENT: Record<string, string> = {
  "stereo-3": "stereo",
  "stereo-5": "stereo",
  "vocal-3": "vocal",
  "vocal-5": "vocal",
  "full-mix-3": "full-mix",
  "full-mix-5": "full-mix",
  "stem-3": "stem",
  "stem-5": "stem",
};

/** Intermediate Studio mix packages (editable in OCC). Keep stable ids for bookings. */
export const PACKAGES: MixPackage[] = [
  {
    id: "stereo",
    category: "mix",
    name: "Mastering Only",
    price: 75,
    days: 2,
    daysMax: 3,
    rush: INTERMEDIATE_RUSH_FEE,
    summary: "Final loudness & polish on a finished stereo mix.",
    includes: mixIncluded({
      send: "finished stereo WAV (no clipping, ~-6dB headroom recommended).",
      delivery: "final mastered WAV + 320kbps MP3.",
      turnaround: "2–3 business days.",
    }),
  },
  {
    id: "vocal",
    category: "mix",
    name: "Vocal Mix",
    price: 150,
    days: 3,
    daysMax: 5,
    rush: INTERMEDIATE_RUSH_FEE,
    summary: "Vocals mixed over a 2-track beat (no beat stems).",
    includes: mixIncluded({
      send: "2-track beat + lead/ad-lib vocal tracks.",
      delivery: "final WAV + 320kbps MP3, instrumental, and show mix.",
      turnaround: "3–5 business days.",
    }),
  },
  {
    id: "full-mix",
    category: "mix",
    name: "Full Mix Only",
    price: 200,
    days: 5,
    daysMax: 7,
    rush: INTERMEDIATE_RUSH_FEE,
    summary: "Full multitrack mix (vocals + beat stems), no master.",
    includes: mixIncluded({
      send: "full tracked-out stems (vocals + beat stems).",
      delivery: "final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV.",
      turnaround: "5–7 business days.",
    }),
  },
  {
    id: "stem",
    category: "mix",
    name: "Full Mix + Master",
    price: 275,
    days: 5,
    daysMax: 7,
    rush: INTERMEDIATE_RUSH_FEE,
    summary: "Full multitrack mix + final master.",
    includes: mixIncluded({
      send: "full tracked-out stems (vocals + beat stems).",
      delivery: "final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV.",
      turnaround: "5–7 business days.",
    }),
  },
  {
    id: "queue-skip",
    category: "mix",
    name: "Queue Skip",
    price: 30,
    days: 1,
    rush: 0,
    summary:
      "Priority intake. Moves files to the front of the intake queue when a slot opens. Does not shorten the turnaround clock on its own.",
    includes: [
      "Priority intake",
      "Moves files to the front of the intake queue when a slot opens",
      "Does not shorten the turnaround clock on its own",
    ],
  },
  {
    id: "full-review",
    category: "mix",
    name: "Full Review",
    price: 150,
    days: 3,
    rush: INTERMEDIATE_RUSH_FEE,
    summary: "Detailed written notes on mix, arrangement, and release readiness.",
    includes: ["Written feedback pass", "Timestamped notes", "2–3 revision rounds of notes"],
  },
  {
    id: "album",
    category: "mix",
    name: "10-Track Album Mix & Master",
    price: 2000,
    days: 21,
    daysMax: 28,
    rush: 350,
    summary: "10-track album mixed & mastered. +$200.00 per additional track.",
    includes: mixIncluded({
      send: "full tracked-out stems (vocals + beat stems) for a 10-track album (+$200.00 per additional track).",
      delivery: "final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV.",
      revisions: "2–3 revisions per track.",
      turnaround: "3–4 weeks, schedule confirmed after files arrive.",
    }),
  },
];

function mixBundlePackage(input: {
  id: string;
  parentName: string;
  tracks: 3 | 5;
  price: number;
  save: number;
  send: string;
  delivery: string;
}): MixPackage {
  const packLabel = input.tracks === 3 ? "3-Track Pack" : "5-Track EP";
  return {
    id: input.id,
    category: "mix",
    name: `${input.parentName} · ${packLabel}`,
    price: input.price,
    days: 7,
    daysMax: 14,
    rush: INTERMEDIATE_RUSH_FEE,
    summary: `${packLabel} for ${input.parentName}. Save $${input.save}. ${MIX_BUNDLE_NOTE}`,
    includes: mixIncluded({
      send: input.send,
      delivery: input.delivery,
      turnaround: `7–14 business days. ${MIX_BUNDLE_NOTE}`,
    }),
  };
}

/** 3-track / 5-track mix bundles (exact fixed totals). Editable as their own Pricing & Packages rows. */
export const MIX_BUNDLE_PACKAGES: MixPackage[] = [
  mixBundlePackage({
    id: "stereo-3",
    parentName: "Mastering Only",
    tracks: 3,
    price: 190,
    save: 35,
    send: "finished stereo WAV (no clipping, ~-6dB headroom recommended).",
    delivery: "final mastered WAV + 320kbps MP3.",
  }),
  mixBundlePackage({
    id: "stereo-5",
    parentName: "Mastering Only",
    tracks: 5,
    price: 300,
    save: 75,
    send: "finished stereo WAV (no clipping, ~-6dB headroom recommended).",
    delivery: "final mastered WAV + 320kbps MP3.",
  }),
  mixBundlePackage({
    id: "vocal-3",
    parentName: "Vocal Mix",
    tracks: 3,
    price: 380,
    save: 70,
    send: "2-track beat + lead/ad-lib vocal tracks.",
    delivery: "final WAV + 320kbps MP3, instrumental, and show mix.",
  }),
  mixBundlePackage({
    id: "vocal-5",
    parentName: "Vocal Mix",
    tracks: 5,
    price: 600,
    save: 150,
    send: "2-track beat + lead/ad-lib vocal tracks.",
    delivery: "final WAV + 320kbps MP3, instrumental, and show mix.",
  }),
  mixBundlePackage({
    id: "full-mix-3",
    parentName: "Full Mix Only",
    tracks: 3,
    price: 510,
    save: 90,
    send: "full tracked-out stems (vocals + beat stems).",
    delivery: "final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV.",
  }),
  mixBundlePackage({
    id: "full-mix-5",
    parentName: "Full Mix Only",
    tracks: 5,
    price: 800,
    save: 200,
    send: "full tracked-out stems (vocals + beat stems).",
    delivery: "final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV.",
  }),
  mixBundlePackage({
    id: "stem-3",
    parentName: "Full Mix + Master",
    tracks: 3,
    price: 700,
    save: 125,
    send: "full tracked-out stems (vocals + beat stems).",
    delivery: "final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV.",
  }),
  mixBundlePackage({
    id: "stem-5",
    parentName: "Full Mix + Master",
    tracks: 5,
    price: 1100,
    save: 275,
    send: "full tracked-out stems (vocals + beat stems).",
    delivery: "final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV.",
  }),
];

export const MIX_BUNDLE_NOTE_COPY = MIX_BUNDLE_NOTE;

export type MixBundleChoice = {
  tracks: 1 | 3 | 5;
  label: string;
  packageId: string;
  save: number | null;
  percent: number | null;
};

export function isMixMasterBundleId(id: string) {
  return id in MIX_BUNDLE_PARENT;
}

export function mixMasterParentId(id: string) {
  return MIX_BUNDLE_PARENT[id] ?? id;
}

export function mixMasterBundleChoices(parentId: string): MixBundleChoice[] {
  if (parentId === "album" || !MIX_MASTER_CARD_IDS.includes(parentId as (typeof MIX_MASTER_CARD_IDS)[number])) {
    return [];
  }
  const three = MIX_BUNDLE_PACKAGES.find((pkg) => pkg.id === `${parentId}-3`);
  const five = MIX_BUNDLE_PACKAGES.find((pkg) => pkg.id === `${parentId}-5`);
  const single = PACKAGES.find((pkg) => pkg.id === parentId);
  if (!single || !three || !five) return [];
  return [
    { tracks: 1, label: "Single", packageId: single.id, save: null, percent: null },
    {
      tracks: 3,
      label: "3-Track Pack",
      packageId: three.id,
      save: Math.round(single.price * 3 - three.price),
      percent: null,
    },
    {
      tracks: 5,
      label: "5-Track EP",
      packageId: five.id,
      save: Math.round(single.price * 5 - five.price),
      percent: null,
    },
  ];
}

/** Single video clip list price — packs quote savings vs this rate. */
export const VIDEO_CLIP_SINGLE_PRICE = 25;

/** Video clip tiers (9:16 client-footage edits). Keep stable ids for bookings / Stripe. */
export const CLIP_PACKAGES: MixPackage[] = [
  {
    id: "clip-single",
    category: "video",
    name: "Single Video Clip",
    price: VIDEO_CLIP_SINGLE_PRICE,
    days: 3,
    rush: 15,
    summary: "One vertical video clip with captions and a platform-ready export.",
    includes: ["Captions / text overlays", "Platform-ready export", "1 revision"],
  },
  {
    id: "clip-6",
    category: "video",
    name: "6-Clip Pack",
    price: 120,
    days: 5,
    rush: 15,
    summary: "Six 9:16 video clips — save $30 vs buying singles at $25 each.",
    includes: ["6 video clip cuts", "Captions / text overlays", "Platform-ready exports", "1 revision"],
  },
  {
    id: "clip-20",
    category: "video",
    name: "20-Clip Pack",
    price: 350,
    days: 7,
    rush: 40,
    summary: "Twenty vertical clips for Reels, TikTok, and Shorts — save $150 vs $25 singles.",
    includes: ["20 video clip cuts", "Captions / text overlays", "Platform-ready exports", "1 revision"],
  },
];

/** Dollars saved vs buying the same count as Single Video Clip at list price. */
export function clipPackSaveVsSingles(pkg: Pick<MixPackage, "id" | "price">, singlePrice = VIDEO_CLIP_SINGLE_PRICE): number | null {
  const count = pkg.id === "clip-6" ? 6 : pkg.id === "clip-20" ? 20 : 0;
  if (!count) return null;
  const save = Math.round(count * singlePrice - pkg.price);
  return save > 0 ? save : null;
}

/** Homepage and Book Me service line. */
export const SERVICE_BOOKING_COPY =
  "Mix & master, video clips, and video editing at flat rates. Pick a package, send your files, and lock it in with a 50% deposit or full payment.";

/** Video services from client footage — no on-location filming or music video shoots. */
export const VIDEO_PACKAGES: MixPackage[] = [
  ...CLIP_PACKAGES,
  {
    id: "visualizer",
    category: "video",
    name: "Visualizer / Lyric Video",
    price: 175,
    days: 7,
    rush: 50,
    summary: "Animated visualizer or lyric video synced to your finished mix.",
    includes: ["Full-length visualizer or lyric cut", "Brand-safe motion", "1080p export", "One revision"],
  },
  {
    id: "edit-grade",
    category: "video",
    name: "Video Editing",
    price: 225,
    days: 7,
    rush: 60,
    summary: "Edit using your client footage — no shoot included.",
    includes: ["Assembly edit from your footage", "Audio sync to your mix", "Two revisions"],
  },
];

export const BUNDLE_PACKAGES: MixPackage[] = [
  {
    id: "remote-drop",
    category: "bundle",
    name: "Complete Release Bundle",
    price: 650,
    days: 7,
    daysMax: 14,
    rush: 150,
    summary:
      "Release pack: full mix + master, 1 client-footage video edit, and 5 clips. No on-location filming.",
    includes: [
      "Full Mix + Master",
      "1 Video Edit (client footage)",
      "5 Video Clips",
    ],
  },
];

export const ALL_BOOK_PACKAGES: MixPackage[] = [
  ...PACKAGES,
  ...MIX_BUNDLE_PACKAGES,
  ...VIDEO_PACKAGES,
  ...BUNDLE_PACKAGES,
];

export function packageTurnaroundLabel(pkg: MixPackage) {
  if (pkg.turnaroundLabel) return pkg.turnaroundLabel;
  if (pkg.id === "queue-skip") return "priority intake";
  if (pkg.daysMax != null && pkg.daysMax !== pkg.days) {
    return `${pkg.days}–${pkg.daysMax} days`;
  }
  return `${pkg.days} ${pkg.days === 1 ? "day" : "days"}`;
}

/** Mix & Master card / booking labels. Video packages keep packageTurnaroundLabel. */
export function mixMasterTurnaroundLabel(pkg: MixPackage) {
  if (pkg.turnaroundLabel) return pkg.turnaroundLabel;
  if (pkg.id === "album" && pkg.days === 21 && pkg.daysMax === 28) return "3–4 weeks";
  if (isMixMasterBundleId(pkg.id) || MIX_MASTER_CARD_IDS.includes(pkg.id as (typeof MIX_MASTER_CARD_IDS)[number])) {
    if (pkg.daysMax != null && pkg.daysMax !== pkg.days) return `${pkg.days}–${pkg.daysMax} business days`;
    return `${pkg.days} business days`;
  }
  return packageTurnaroundLabel(pkg);
}

export function packageOffersMixedStems(packageId: string) {
  return MIXED_STEMS_PARENT_IDS.has(mixMasterParentId(packageId));
}

export function clampAlbumMixedStemsTracks(tracks: unknown) {
  const n = typeof tracks === "number" ? tracks : Number(tracks);
  if (!Number.isFinite(n)) return ALBUM_MIXED_STEMS_MIN_TRACKS;
  return Math.min(ALBUM_MIXED_STEMS_MAX_TRACKS, Math.max(ALBUM_MIXED_STEMS_MIN_TRACKS, Math.round(n)));
}

/** Track count the $35 mixed-stems fee scales across. 0 when the package does not offer the add-on. */
export function mixedStemsTrackCount(packageId: string, albumTracks?: unknown) {
  if (!packageOffersMixedStems(packageId)) return 0;
  if (mixMasterParentId(packageId) === "album") return clampAlbumMixedStemsTracks(albumTracks);
  if (packageId.endsWith("-5")) return 5;
  if (packageId.endsWith("-3")) return 3;
  return 1;
}

/** Extra tracks beyond the 10 included in the 10-Track Album Mix & Master package. */
export function albumExtraTrackCount(packageId: string, albumTracks?: unknown) {
  if (mixMasterParentId(packageId) !== "album") return 0;
  return Math.max(0, clampAlbumMixedStemsTracks(albumTracks) - ALBUM_INCLUDED_TRACKS);
}

export function albumExtraTracksFeeDollars(
  packageId: string,
  albumTracks?: unknown,
  feePerTrack = ALBUM_EXTRA_TRACK_FEE,
) {
  const extra = albumExtraTrackCount(packageId, albumTracks);
  if (extra <= 0 || !Number.isFinite(feePerTrack) || feePerTrack <= 0) return 0;
  return extra * feePerTrack;
}

export function mixedStemsFeeDollars(packageId: string, selected: boolean, albumTracks?: unknown) {
  if (!selected) return 0;
  return mixedStemsTrackCount(packageId, albumTracks) * MIXED_STEMS_FEE_PER_TRACK;
}

export function stripMixedStemsAddonNote(line: string) {
  return line.replace(/\s*Individual mixed stems available as a paid add-on\.?/gi, "").replace(/\s+/g, " ").trim();
}

export function visiblePackageIncludes(lines: string[] | undefined) {
  return (lines ?? []).map(stripMixedStemsAddonNote).filter(Boolean);
}

/** Standard window on one line, rush fee labeled so it is not read as the standard turnaround. */
export function packageRushLines(standardLabel: string, rushFee: number) {
  return {
    standard: `Standard: ${standardLabel}`,
    rush: rushFee > 0 ? `Rush: (+$${rushFee.toFixed(2)})` : "",
  };
}

export const QUEUE_SKIP_COPY =
  "Priority intake. Moves files to the front of the intake queue when a slot opens. Does not shorten the turnaround clock on its own.";

export const RUSH_TURNAROUND_COPY =
  "Separate add-on. +$50.00 on qualifying mix tiers; varies by video/bundle tier; Full Album +$350.00. Does not replace Queue Skip. Select both for front-of-line intake and faster delivery.";

/** Queue Skip is intake-only. Rush Turnaround is a separate add-on on eligible packages. */
export function packageAllowsRushTurnaround(packageId: string) {
  return packageId !== "queue-skip";
}

/** Queue Skip can be added on top of a service package. It is not itself a rush tier. */
export function packageAllowsQueueSkipAddon(packageId: string) {
  return packageId !== "queue-skip";
}

export function packageQuotedPriceCents(
  pkg: MixPackage,
  rush: boolean,
  options?: {
    extraRevision?: boolean;
    mixedStems?: boolean;
    albumTracks?: unknown;
    queueSkipFee?: number;
    extraRevisionFee?: number;
    extraAlbumTrackFee?: number;
  },
) {
  const extra = options?.extraRevision ? (options.extraRevisionFee ?? EXTRA_REVISION_FEE) : 0;
  const stems = mixedStemsFeeDollars(pkg.id, Boolean(options?.mixedStems), options?.albumTracks);
  const extraAlbumTracks = albumExtraTracksFeeDollars(
    pkg.id,
    options?.albumTracks,
    options?.extraAlbumTrackFee ?? ALBUM_EXTRA_TRACK_FEE,
  );
  const queueSkip =
    pkg.id !== "queue-skip" && typeof options?.queueSkipFee === "number" && options.queueSkipFee > 0
      ? options.queueSkipFee
      : 0;
  const total = pkg.price + extraAlbumTracks + (rush ? pkg.rush : 0) + extra + stems + queueSkip;
  return Math.round(total * 100);
}

export function packageNeedsStems(pkg: MixPackage | null | undefined) {
  if (!pkg || pkg.category !== "mix") return false;
  return !STEMLESS_BOOK_PACKAGE_IDS.has(pkg.id);
}

export function packageDueTodayCents(quotedPriceCents: number, payment: "deposit" | "full") {
  if (payment === "full") return quotedPriceCents;
  return Math.round(quotedPriceCents / 2);
}

export const ARTISTS: MapArtist[] = [
  {
    id: "nova",
    name: "Nova Kane",
    city: "Atlanta",
    region: "GA",
    lat: 33.749,
    lng: -84.388,
    bio: "Melodic trap writer cutting late-night records out of a spare bedroom.",
    platform: "Instagram",
    handle: "@10kdemo_nova",
    track: "Violet Exit",
    status: "Scheduled",
  },
  {
    id: "milo",
    name: "Milo Voss",
    city: "Houston",
    region: "TX",
    lat: 29.7604,
    lng: -95.3698,
    bio: "Slow-roll hooks and talk-box adlibs. Wants notes on the pocket.",
    platform: "TikTok",
    handle: "@10kdemo_milo",
    track: "Trunk Psalm",
    status: "In Queue",
  },
  {
    id: "sable",
    name: "Sable Reed",
    city: "Chicago",
    region: "IL",
    lat: 41.8781,
    lng: -87.6298,
    bio: "Drill cadences with a sung chorus. Asking for arrangement notes.",
    platform: "X / Twitter",
    handle: "@10kdemo_sable",
    track: "Lake Effect",
    status: "Reacted",
  },
  {
    id: "juni",
    name: "Juni Park",
    city: "Los Angeles",
    region: "CA",
    lat: 34.0522,
    lng: -118.2437,
    bio: "Alt R&B sessions with stacked harmonies and a soft lead.",
    platform: "YouTube",
    handle: "@10kdemo_juni",
    track: "After the Take",
    status: "Premiered",
  },
  {
    id: "ari",
    name: "Ari Quinn",
    city: "Brooklyn",
    region: "NY",
    lat: 40.6782,
    lng: -73.9442,
    bio: "Sample-flip boom bap with a short verse and a long hook.",
    platform: "Instagram",
    handle: "@10kdemo_ari",
    track: "Crown Heights, 2am",
    status: "Scheduled",
  },
  {
    id: "tess",
    name: "Tess Morrow",
    city: "Miami",
    region: "FL",
    lat: 25.7617,
    lng: -80.1918,
    bio: "Club records aimed at a Friday react. Wants mix-balance notes.",
    platform: "TikTok",
    handle: "@10kdemo_tess",
    track: "Ocean Drive Demo",
    status: "In Queue",
  },
  {
    id: "caleb",
    name: "Caleb Ortiz",
    city: "Phoenix",
    region: "AZ",
    lat: 33.4484,
    lng: -112.074,
    bio: "Guitar-trap hybrid. Looking for a read on the chorus lift.",
    platform: "YouTube",
    handle: "@10kdemo_caleb",
    track: "Heat Waiver",
    status: "Reacted",
  },
  {
    id: "nia",
    name: "Nia Brooks",
    city: "Detroit",
    region: "MI",
    lat: 42.3314,
    lng: -83.0458,
    bio: "Soulful rap with a live bass line under the 808.",
    platform: "X / Twitter",
    handle: "@10kdemo_nia",
    track: "Woodward Lights",
    status: "Premiered",
  },
];

export const VAULT_FILES: VaultFile[] = [
  {
    id: "vault-night",
    name: "Night Shift (untagged)",
    tier: "Vault Access",
    detail: "Tagged-free MP3 preview of the member edit.",
    href: "/audio/night-shift.wav",
  },
  {
    id: "vault-gold",
    name: "Gold Hour (untagged)",
    tier: "Vault Access",
    detail: "Smooth R&B loop from the monthly kit.",
    href: "/audio/gold-hour.wav",
  },
  {
    id: "vault-quiet",
    name: "Quiet Money (member edit)",
    tier: "Vault Access",
    detail: "Lo-fi edit held for the vault.",
    href: "/audio/quiet-money.wav",
  },
  {
    id: "vault-cold",
    name: "Cold Block stem preview",
    tier: "Studio VIP",
    detail: "Preview bounce of the stem folder.",
    href: "/audio/cold-block.wav",
  },
  {
    id: "vault-red",
    name: "Red Alert (exclusive drop)",
    tier: "Studio VIP",
    detail: "Monthly beat that does not hit the public store.",
    href: "/audio/red-alert.wav",
  },
  {
    id: "vault-sun",
    name: "Sun Circuit loop kit",
    tier: "Studio VIP",
    detail: "Percussion loops from the monthly kit.",
    href: "/audio/sun-circuit.wav",
  },
];

export const FEEDBACK_FOCUSES = [
  "Mix balance",
  "Hook and arrangement",
  "Vocal performance",
  "Lyrics",
  "Overall vibe",
  "Release readiness",
] as const;

export const SHOUTOUT_PLATFORMS: SocialPlatform[] = [
  "Instagram",
  "TikTok",
  "YouTube",
  "X / Twitter",
  "Facebook",
  "Threads",
  "Word of mouth",
  "Other",
];

export function socialHref(platform: string, handle: string) {
  const name = handle.replace(/^@/, "");
  switch (platform) {
    case "TikTok":
      return `https://www.tiktok.com/@${name}`;
    case "X / Twitter":
    case "X":
      return `https://x.com/${name}`;
    case "YouTube":
      return `https://www.youtube.com/@${name}`;
    case "Facebook":
      return `https://www.facebook.com/${name}`;
    case "Threads":
      return `https://www.threads.net/@${name}`;
    case "Word of mouth":
    case "Other":
      return "#";
    default:
      return `https://instagram.com/${name}`;
  }
}

export function licenseById(id: LicenseId) {
  const license = LICENSES.find((item) => item.id === id);
  if (!license) throw new Error(`Unknown license: ${id}`);
  return license;
}

export function packageById(id: string) {
  if (id === "clips") return CLIP_PACKAGES.find((item) => item.id === "clip-6") ?? null;
  return ALL_BOOK_PACKAGES.find((item) => item.id === id) ?? null;
}

/** Admin / Stripe lookup: package id → price in USD cents (before rush). */
export function bookPackagePriceCents(id: string) {
  const pack = packageById(id);
  return pack ? Math.round(pack.price * 100) : null;
}
