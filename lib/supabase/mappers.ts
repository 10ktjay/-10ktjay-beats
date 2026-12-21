import type {
  HistoryEvent,
  MixBooking,
  OrderRecord,
  ReactSubmission,
} from "@/lib/account-data";
import type { AccountTierId, DawOption } from "@/lib/account-data";
import { DAW_OPTIONS, DEFAULT_NOTIFICATIONS } from "@/lib/account-data";
import type { Beat } from "@/lib/types";
import { normalizePermissions } from "@/lib/auth/permissions";
import type { AuthUser } from "@/lib/auth-types";
import { parsePreviewMode } from "@/lib/previewClip";
import { rewriteStoredMediaUrl } from "@/lib/r2";
import {
  activityKindFromCategory,
  boolToNotifications,
  type ActivityRow,
  type BeatRow,
  type BookingRow,
  type OrderRow,
  type ProfileRow,
  type ReactionRow,
} from "@/lib/supabase/types";

const DEFAULT_GRADIENT =
  "linear-gradient(145deg, #1a0a0c 0%, #881337 55%, #e11d48 140%)";

export function mapBeatRow(row: BeatRow): Beat {
  const id = row.slug?.trim() || row.id;
  const coverUrl = row.cover_url?.trim() || null;
  const priceBasic = row.price_basic != null ? Number(row.price_basic) : null;
  const pricePremium = row.price_premium != null ? Number(row.price_premium) : null;
  const priceExclusive = row.price_exclusive != null ? Number(row.price_exclusive) : null;
  return {
    id,
    title: row.title?.trim() || "Untitled Beat",
    style: row.genre?.trim() || "Type Beat",
    genre: row.genre?.trim() || "Trap",
    mood: row.mood?.trim() || "Dark",
    bpm: Number(row.bpm) || 140,
    key: row.key?.trim() || "Am",
    tags: [row.genre, row.mood].filter((value): value is string => Boolean(value?.trim())),
    audio: row.preview_url?.trim() || "",
    coverUrl: coverUrl && /^https?:\/\//i.test(coverUrl) ? coverUrl : null,
    gradient:
      coverUrl?.startsWith("linear-gradient")
        ? coverUrl
        : DEFAULT_GRADIENT,
    publishedAt: (row.created_at ?? "2026-01-01").slice(0, 10),
    priceBasic: Number.isFinite(priceBasic) && (priceBasic as number) > 0 ? priceBasic : null,
    pricePremium: Number.isFinite(pricePremium) && (pricePremium as number) > 0 ? pricePremium : null,
    priceExclusive:
      Number.isFinite(priceExclusive) && (priceExclusive as number) > 0 ? priceExclusive : null,
    previewStartSec:
      row.preview_start_sec != null && Number.isFinite(Number(row.preview_start_sec))
        ? Math.max(0, Math.trunc(Number(row.preview_start_sec)))
        : 0,
    previewWindowMode: parsePreviewMode(row.preview_mode),
  };
}

export function mapProfileToUser(row: ProfileRow): AuthUser {
  const displayName = row.display_name?.trim() || row.email?.split("@")[0] || "Producer";
  const artistName = row.artist_name?.trim() || displayName;
  const daw = normalizeDaw(row.daw);
  const tier = normalizeTier(row.membership_tier);
  const year = row.created_at ? new Date(row.created_at).getFullYear() : 2026;
  const creatorRole = normalizeCreatorRole(row.creator_role);
  const proSociety = normalizeProSociety(row.pro_society);
  return {
    id: row.id,
    displayName,
    artistName,
    firstName: row.first_name?.trim() || "",
    lastName: row.last_name?.trim() || "",
    bio: row.bio?.trim() || "",
    location: row.location?.trim() || "",
    avatarUrl: rewriteStoredMediaUrl(row.avatar_url) || null,
    socialInstagram: row.social_instagram?.trim() || "",
    socialX: row.social_x?.trim() || "",
    creatorRole,
    proSociety,
    ipiCae: row.ipi_cae?.trim() || "",
    daw,
    email: (row.email ?? "").toLowerCase(),
    tier,
    sinceYear: Number.isFinite(year) ? year : 2026,
    initial: displayName.slice(0, 1).toUpperCase(),
    notifications: boolToNotifications(row.email_notifications),
    permissions: normalizePermissions(row.permissions),
    isBanned: Boolean(row.is_banned),
    bannedReason: row.banned_reason ?? null,
    role: row.role ?? "user",
  };
}

function normalizeCreatorRole(value: string | null | undefined): AuthUser["creatorRole"] {
  const role = (value ?? "").trim().toLowerCase();
  if (role === "artist" || role === "producer" || role === "both") return role;
  return "";
}

function normalizeProSociety(value: string | null | undefined): AuthUser["proSociety"] {
  const society = (value ?? "").trim().toUpperCase();
  if (!society) return "";
  if (["BMI", "ASCAP", "SESAC", "GMR", "SOCAN", "PRS", "OTHER"].includes(society)) {
    return (society === "OTHER" ? "Other" : society) as AuthUser["proSociety"];
  }
  return "Other";
}

export function mapOrderRow(row: OrderRow): OrderRecord {
  const items = normalizeItems(row.items);
  return {
    id: row.order_number?.trim() || `#10K-${row.id.slice(0, 6).toUpperCase()}`,
    date: (row.created_at ?? "").slice(0, 10),
    itemCount: items.length || 1,
    total: Number(row.total_amount) || 0,
    items,
  };
}

export function mapBookingRow(row: BookingRow): MixBooking {
  const payment =
    row.payment_option === "full" || row.payment_option === "paid_in_full" ? "full" : "deposit";
  return {
    id: row.id,
    projectTitle: row.project_title?.trim() || "Untitled project",
    packageName: row.package_name?.trim() || "Mixing",
    rush: Boolean(row.rush),
    payment,
    status: normalizeBookingStatus(row.status),
    notes: row.mix_notes ?? undefined,
    editingNotes: row.editing_notes ?? undefined,
    referenceUrl: row.reference_url ?? undefined,
    masterHref: undefined,
  };
}

export function mapReactionRow(row: ReactionRow): ReactSubmission {
  return {
    id: row.id,
    trackTitle: row.track_title?.trim() || "Untitled track",
    submittedAt: (row.created_at ?? "").slice(0, 10),
    consent: row.consent_public ? "public" : "private",
    status: normalizeReactStatus(row.status),
    feedback: undefined,
  };
}

export function mapActivityRow(row: ActivityRow): HistoryEvent {
  return {
    id: row.id,
    kind: activityKindFromCategory(row.category),
    title: row.title?.trim() || "Activity",
    detail: row.details?.trim() || "",
    at: row.created_at ?? new Date().toISOString(),
  };
}

function normalizeTier(value: string | null | undefined): AccountTierId {
  const tier = (value ?? "free").toLowerCase();
  if (tier === "insider" || tier === "vip" || tier === "free") return tier;
  return "free";
}

function normalizeDaw(value: string | null | undefined): DawOption | "" {
  if (!value) return "Avid Pro Tools";
  const match = DAW_OPTIONS.find((option) => option.toLowerCase() === value.toLowerCase());
  return match ?? (DAW_OPTIONS.includes(value as DawOption) ? (value as DawOption) : "Avid Pro Tools");
}

function normalizeItems(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object") {
        const record = item as Record<string, unknown>;
        const title = typeof record.title === "string" ? record.title : "Item";
        const license = typeof record.license === "string" ? record.license : "";
        return license ? `${title} · ${license}` : title;
      }
      return String(item);
    });
  }
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}

function normalizeBookingStatus(value: string | null | undefined): MixBooking["status"] {
  const status = (value ?? "").toLowerCase();
  if (status.includes("await")) return "Awaiting Stems";
  if (status.includes("revision")) return "Revision";
  if (status.includes("deliver")) return "Delivered";
  return "In Progress";
}

function normalizeReactStatus(value: string | null | undefined): ReactSubmission["status"] {
  const status = (value ?? "").toLowerCase();
  if (status.includes("complete")) return "Reviewed";
  if (status.includes("live") || status.includes("premiere")) return "Live";
  if (status.includes("review")) return "Reviewed";
  return "Queued";
}

export function emptyNotifications() {
  return { ...DEFAULT_NOTIFICATIONS };
}
