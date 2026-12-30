export type LicenseId = "basic" | "premium" | "exclusive";

export type BeatSection = {
  id: "intro" | "hook" | "verse";
  label: string;
  start: number;
  end: number;
};

export type PreviewMode = "full" | "layers";

export type Beat = {
  id: string;
  title: string;
  style: string;
  genre: string;
  mood: string;
  bpm: number;
  key: string;
  tags: string[];
  audio: string;
  /** Isolated layers / stems preview when Preview Mode is enabled. */
  layersAudio?: string | null;
  /** Optional Club / Vocal stem previews (Flat uses `audio`). */
  clubAudio?: string | null;
  vocalAudio?: string | null;
  previewModeEnabled?: boolean;
  /** 45s unpaid preview window start (seconds). */
  previewStartSec?: number | null;
  /** 45s preview window mode — see lib/previewClip PreviewMode. */
  previewWindowMode?: "first45" | "manual" | "auto" | null;
  /** Full track duration in seconds when known (upload metadata / audio). */
  durationSec?: number | null;
  /** Section markers (seconds). Fallbacks: 0 / ~18% / ~38% of duration. */
  introSec?: number | null;
  hookSec?: number | null;
  verseSec?: number | null;
  gradient: string;
  /** Optional R2/CDN cover image URL (preferred over procedural gradient art). */
  coverUrl?: string | null;
  /** ISO date (YYYY-MM-DD) when the beat was first published to the store. */
  publishedAt: string;
  sortOrder?: number;
  /** Per-beat license overrides (USD). Null/undefined falls back to site license defaults. */
  priceBasic?: number | null;
  pricePremium?: number | null;
  priceExclusive?: number | null;
  /** Optional absolute sale override when this beat is included in an active master sale. */
  salePrice?: number | null;
};

export type StorefrontPack = {
  id: string;
  title: string;
  coverUrl: string | null;
  previewUrl: string | null;
  /** Isolated layers preview URL when Preview Mode is enabled. */
  layersPreviewUrl?: string | null;
  previewModeEnabled?: boolean;
  previewStartSec?: number | null;
  previewWindowMode?: "first45" | "manual" | "auto" | null;
  durationSec?: number | null;
  fileUrl: string | null;
  createdAt: string;
  sortOrder: number;
  price?: number | null;
  salePrice?: number | null;
  bpm?: number | null;
  key?: string | null;
  genre?: string | null;
  /** Lead-magnet freebie: $0 + enabled → name/email unlock. */
  isFreebie?: boolean;
  kind?: "pack" | "vault";
};

export type StorefrontPhoto = {
  id: string;
  title: string;
  imageUrl: string;
  createdAt: string;
  sortOrder: number;
  price?: number | null;
  salePrice?: number | null;
};

export type LicenseTerms = {
  advance: string;
  masterRoyalty: string;
  publishingSplit: string;
  credit: string;
};

export type CartItem = {
  beatId: string;
  title: string;
  gradient: string;
  license: LicenseId;
  price: number;
};

export type BookPackageCategory = "mix" | "video" | "bundle";

export type MixPackage = {
  id: string;
  category: BookPackageCategory;
  name: string;
  price: number;
  /** Minimum turnaround in days (also used for date-window warnings). */
  days: number;
  /** Optional upper bound for ranged turnaround (e.g. 7–14 days). */
  daysMax?: number;
  rush: number;
  summary: string;
  includes: string[];
  /**
   * Absolute sale price override in dollars.
   * null/undefined = unset; 0 = free. Applied live on storefront + booking quote.
   */
  salePrice?: number | null;
  /** Owner overrides from /admin. saveBadge: null = automatic, 0 = hidden. */
  saveBadge?: number | null;
  promoBadge?: string;
  turnaroundLabel?: string;
  revisionsLabel?: string;
};

export type MapStatus = "In Queue" | "Scheduled" | "Reacted" | "Premiered" | "Completed";

export type SocialPlatform =
  | "Instagram"
  | "TikTok"
  | "YouTube"
  | "X / Twitter"
  | "Facebook"
  | "Threads"
  | "Word of mouth"
  | "Other";

export type MapArtist = {
  id: string;
  name: string;
  city: string;
  region: string;
  lat: number;
  lng: number;
  bio: string;
  platform: SocialPlatform;
  handle: string;
  track: string;
  status: MapStatus;
  /** Public map badge: "#N in line" or "Completed". */
  queueLabel?: string;
};

export type MemberTier = {
  id: "free" | "insider" | "vip";
  name: string;
  price: number;
  best?: boolean;
  discordRole: string;
  tagline: string;
  perks: string[];
};

export type PatreonTier = {
  id: "free" | "vault-access" | "inner-circle" | "studio-vip";
  name: string;
  /** Exact card heading when the default name + price layout should not be used. */
  title?: string;
  price: number;
  best?: boolean;
  limited?: string;
  discordRole: string;
  tagline: string;
  details?: string;
  perks: string[];
  cta?: string;
};

export type VaultFile = {
  id: string;
  name: string;
  tier: "Vault Access" | "Studio VIP";
  detail: string;
  href: string;
};
