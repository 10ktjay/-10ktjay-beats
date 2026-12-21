import type { AccountTierId, HistoryKind, NotificationPrefs } from "@/lib/account-data";

export type ProfileRow = {
  id: string;
  display_name: string | null;
  email: string | null;
  daw: string | null;
  membership_tier: AccountTierId | string | null;
  email_notifications: boolean | null;
  created_at: string | null;
  updated_at: string | null;
  permissions?: unknown;
  is_banned?: boolean | null;
  banned_reason?: string | null;
  role?: string | null;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  artist_name?: string | null;
  bio?: string | null;
  location?: string | null;
  avatar_url?: string | null;
  social_instagram?: string | null;
  social_x?: string | null;
  creator_role?: string | null;
  pro_society?: string | null;
  ipi_cae?: string | null;
};

export type BeatRow = {
  id: string;
  title: string | null;
  slug: string | null;
  genre: string | null;
  mood: string | null;
  bpm: number | null;
  key: string | null;
  created_at: string | null;
  price_basic: number | null;
  price_premium: number | null;
  price_exclusive: number | null;
  cover_url: string | null;
  preview_url: string | null;
  is_published?: boolean | null;
  sort_order?: number | null;
  is_featured?: boolean | null;
  preview_start_sec?: number | null;
  preview_mode?: "first45" | "manual" | "auto" | string | null;
};

export type TrackRow = {
  id: string;
  release_id: string;
  track_number: number;
  title: string;
  duration_sec: number | null;
  r2_audio_key: string | null;
  waveform_json: unknown;
  allow_offline_download: boolean;
  created_at: string | null;
  preview_start_sec?: number | null;
  preview_mode?: "first45" | "manual" | "auto" | string | null;
};

export type OrderRow = {
  id: string;
  user_id: string | null;
  order_number: string | null;
  items: unknown;
  created_at: string | null;
  status: string | null;
  total_amount: number | null;
};

export type BookingRow = {
  id: string;
  user_id: string | null;
  client_name: string | null;
  project_title: string | null;
  package_id?: string | null;
  package_name: string | null;
  rush: boolean | null;
  status: string | null;
  created_at: string | null;
  reference_url: string | null;
  stems_url: string | null;
  mix_notes: string | null;
  editing_notes?: string | null;
  client_email: string | null;
  payment_option: string | null;
  quoted_price_cents?: number | null;
  due_today_cents?: number | null;
  attestation_hash?: string | null;
  attested_at?: string | null;
  consent_granted?: boolean | null;
};

export type ReactionRow = {
  id: string;
  user_id: string | null;
  artist_name: string | null;
  track_title: string | null;
  genre: string | null;
  location: string | null;
  bio: string | null;
  track_url: string | null;
  status: string | null;
  created_at: string | null;
  social_handle: string | null;
  consent_public: boolean | null;
  feedback_focus: string | null;
  attestation_hash?: string | null;
  attested_at?: string | null;
  consent_granted?: boolean | null;
  completed_at?: string | null;
  lat?: number | null;
  lng?: number | null;
};

export type ActivityRow = {
  id: string;
  user_id: string | null;
  title: string | null;
  created_at: string | null;
  details: string | null;
  category: string | null;
};

export type ProfilePatch = {
  display_name?: string;
  email?: string;
  daw?: string;
  membership_tier?: AccountTierId;
  email_notifications?: boolean;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  artist_name?: string | null;
  bio?: string | null;
  location?: string | null;
  avatar_url?: string | null;
  social_instagram?: string | null;
  social_x?: string | null;
  creator_role?: string | null;
  pro_society?: string | null;
  ipi_cae?: string | null;
};

/** Core columns always present on profiles. */
export const PROFILE_SELECT_CORE =
  "id,display_name,email,daw,membership_tier,email_notifications,created_at,updated_at,permissions,is_banned,banned_reason,role,stripe_customer_id,stripe_subscription_id";

/** Extended account UX columns (requires 20261220_profile_account_fields migration). */
export const PROFILE_SELECT_FULL =
  `${PROFILE_SELECT_CORE},first_name,last_name,artist_name,bio,location,avatar_url,social_instagram,social_x,creator_role,pro_society,ipi_cae`;

export type NotificationsToBool = NotificationPrefs | boolean;

export function notificationsEnabled(prefs: NotificationPrefs) {
  return prefs.drops || prefs.orderUpdates || prefs.reactFeedback || prefs.mixStatus;
}

export function boolToNotifications(value: boolean | null | undefined): NotificationPrefs {
  const on = value !== false;
  return {
    drops: on,
    orderUpdates: on,
    reactFeedback: on,
    mixStatus: on,
  };
}

export function mapActivityCategory(kind: HistoryKind | string | null | undefined): string {
  if (!kind) return "account";
  return kind;
}

export function activityKindFromCategory(category: string | null | undefined): HistoryKind {
  const value = (category ?? "account").toLowerCase();
  if (
    value === "order" ||
    value === "download" ||
    value === "submission" ||
    value === "booking" ||
    value === "account" ||
    value === "contact"
  ) {
    return value;
  }
  if (value.includes("order")) return "order";
  if (value.includes("download")) return "download";
  if (value.includes("react") || value.includes("submission")) return "submission";
  if (value.includes("book") || value.includes("mix")) return "booking";
  if (value.includes("contact")) return "contact";
  return "account";
}
