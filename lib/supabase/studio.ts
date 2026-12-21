import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AccountTierId,
  HistoryEvent,
  HistoryKind,
  MixBooking,
  NotificationPrefs,
  OrderRecord,
  ReactSubmission,
} from "@/lib/account-data";
import type { AttestationRecord } from "@/lib/attestation";
import type { AuthUser } from "@/lib/auth-types";
import type { Beat } from "@/lib/types";
import type { VaultRelease, VaultTrack } from "@/lib/vault";
import {
  mapActivityRow,
  mapBeatRow,
  mapBookingRow,
  mapOrderRow,
  mapProfileToUser,
  mapReactionRow,
} from "@/lib/supabase/mappers";
import {
  mapActivityCategory,
  notificationsEnabled,
  PROFILE_SELECT_CORE,
  PROFILE_SELECT_FULL,
  type ProfilePatch,
  type ProfileRow,
} from "@/lib/supabase/types";
import {
  applyPublicVisibilityFilterNoStatus,
  filterPubliclyVisible,
  withOptionalVisibility,
} from "@/lib/visibility";

function isMissingColumnError(message: string) {
  const lower = message.toLowerCase();
  return (
    (lower.includes("does not exist") ||
      lower.includes("could not find") ||
      lower.includes("schema cache")) &&
    (lower.includes("column") ||
      lower.includes("first_name") ||
      lower.includes("avatar_url") ||
      lower.includes("artist_name") ||
      lower.includes("ipi_cae") ||
      lower.includes("pro_society") ||
      lower.includes("social_"))
  );
}

async function selectProfile(client: SupabaseClient, userId: string) {
  const full = await client
    .from("profiles")
    .select(PROFILE_SELECT_FULL)
    .eq("id", userId)
    .maybeSingle();
  if (!full.error) return full.data as ProfileRow | null;
  if (!isMissingColumnError(full.error.message)) throw full.error;

  const core = await client
    .from("profiles")
    .select(PROFILE_SELECT_CORE)
    .eq("id", userId)
    .maybeSingle();
  if (core.error) throw core.error;
  return core.data as ProfileRow | null;
}

async function selectProfileAfterWrite(client: SupabaseClient, userId: string) {
  const row = await selectProfile(client, userId);
  if (!row) throw new Error("Profile not found after save.");
  return row;
}

export async function fetchBeats(client: SupabaseClient): Promise<Beat[]> {
  const baseSelect =
    "id,title,slug,genre,mood,bpm,key,created_at,price_basic,price_premium,price_exclusive,cover_url,preview_url";
  const result = await withOptionalVisibility({
    withVisibility: () =>
      applyPublicVisibilityFilterNoStatus(
        client
          .from("beats")
          .select(`${baseSelect},is_published,sort_order,is_hidden,hidden_at,deleted_at`)
          .eq("is_published", true)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: false }),
      ),
    withoutVisibility: async () => {
      const published = await client
        .from("beats")
        .select(`${baseSelect},is_published,sort_order`)
        .eq("is_published", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (!published.error) return published;
      return client.from("beats").select(baseSelect).order("created_at", { ascending: false });
    },
  });
  if (result.error) throw new Error(result.error);
  return filterPubliclyVisible(result.data)
    .map((row) => mapBeatRow(row as Parameters<typeof mapBeatRow>[0]))
    .filter((beat) => Boolean(beat.audio) && !beat.audio.startsWith("/audio/"));
}

export async function fetchProfile(client: SupabaseClient, userId: string): Promise<AuthUser | null> {
  const data = await selectProfile(client, userId);
  return data ? mapProfileToUser(data) : null;
}

export async function upsertProfile(
  client: SupabaseClient,
  userId: string,
  patch: ProfilePatch & { email?: string },
) {
  const { error } = await client.from("profiles").upsert(
    {
      id: userId,
      ...patch,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
  if (error) {
    // Retry without extended columns when migration has not been applied yet.
    if (isMissingColumnError(error.message)) {
      const {
        first_name: _f,
        last_name: _l,
        artist_name: _a,
        bio: _b,
        location: _loc,
        avatar_url: _av,
        social_instagram: _ig,
        social_x: _x,
        creator_role: _cr,
        pro_society: _pro,
        ipi_cae: _ipi,
        ...core
      } = patch;
      const retry = await client.from("profiles").upsert(
        {
          id: userId,
          ...core,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" },
      );
      if (retry.error) throw new Error(retry.error.message || "Could not save profile.");
      return mapProfileToUser(await selectProfileAfterWrite(client, userId));
    }
    throw new Error(error.message || "Could not save profile.");
  }
  return mapProfileToUser(await selectProfileAfterWrite(client, userId));
}

export async function updateProfileRow(
  client: SupabaseClient,
  userId: string,
  patch: ProfilePatch,
) {
  const { error } = await client
    .from("profiles")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", userId);
  if (error) {
    if (isMissingColumnError(error.message)) {
      const {
        first_name: _f,
        last_name: _l,
        artist_name: _a,
        bio: _b,
        location: _loc,
        avatar_url: _av,
        social_instagram: _ig,
        social_x: _x,
        creator_role: _cr,
        pro_society: _pro,
        ipi_cae: _ipi,
        ...core
      } = patch;
      if (Object.keys(core).length === 0) {
        throw new Error(
          "Profile extras need a database update. Run migration 20261220_profile_account_fields.sql in Supabase.",
        );
      }
      const retry = await client
        .from("profiles")
        .update({ ...core, updated_at: new Date().toISOString() })
        .eq("id", userId);
      if (retry.error) throw retry.error;
      return mapProfileToUser(await selectProfileAfterWrite(client, userId));
    }
    throw error;
  }
  return mapProfileToUser(await selectProfileAfterWrite(client, userId));
}

export async function fetchOrders(client: SupabaseClient, userId: string): Promise<OrderRecord[]> {
  const { data, error } = await client
    .from("orders")
    .select("id,user_id,order_number,items,created_at,status,total_amount")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapOrderRow);
}

export async function fetchBookings(client: SupabaseClient, userId: string): Promise<MixBooking[]> {
  const { data, error } = await client
    .from("bookings")
    .select(
      "id,user_id,client_name,project_title,package_id,package_name,rush,status,created_at,reference_url,stems_url,mix_notes,editing_notes,client_email,payment_option,quoted_price_cents,due_today_cents",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapBookingRow);
}

export async function fetchReactions(
  client: SupabaseClient,
  userId: string,
): Promise<ReactSubmission[]> {
  const { data, error } = await client
    .from("reactions")
    .select(
      "id,user_id,artist_name,track_title,genre,location,bio,track_url,status,created_at,social_handle,consent_public,feedback_focus",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapReactionRow);
}

export async function fetchPublicReactions(client: SupabaseClient): Promise<ReactSubmission[]> {
  const cols =
    "id,user_id,artist_name,track_title,genre,location,bio,track_url,status,created_at,social_handle,consent_public,feedback_focus";
  const withVisibility = await client
    .from("reactions")
    .select(`${cols},is_hidden,hidden_at,deleted_at`)
    .eq("consent_public", true)
    .or("is_hidden.is.null,is_hidden.eq.false")
    .is("hidden_at", null)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(40);
  if (!withVisibility.error) return (withVisibility.data ?? []).map(mapReactionRow);

  const message = withVisibility.error.message.toLowerCase();
  const missingVisibility =
    (message.includes("is_hidden") || message.includes("hidden_at") || message.includes("deleted_at")) &&
    (message.includes("does not exist") || message.includes("could not find") || message.includes("schema cache"));
  if (!missingVisibility) throw withVisibility.error;

  const fallback = await client
    .from("reactions")
    .select(cols)
    .eq("consent_public", true)
    .order("created_at", { ascending: false })
    .limit(40);
  if (fallback.error) throw fallback.error;
  return (fallback.data ?? []).map(mapReactionRow);
}

export async function fetchActivity(client: SupabaseClient, userId: string): Promise<HistoryEvent[]> {
  const { data, error } = await client
    .from("activity_history")
    .select("id,user_id,title,created_at,details,category")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapActivityRow);
}

export async function insertActivity(
  client: SupabaseClient,
  userId: string,
  event: { title: string; detail: string; kind: HistoryKind },
) {
  const { data, error } = await client
    .from("activity_history")
    .insert({
      user_id: userId,
      title: event.title,
      details: event.detail,
      category: mapActivityCategory(event.kind),
    })
    .select("id,user_id,title,created_at,details,category")
    .single();
  if (error) throw error;
  return mapActivityRow(data);
}

export async function findOrderByNumber(client: SupabaseClient, orderNumber: string) {
  const { data, error } = await client
    .from("orders")
    .select("id,user_id,order_number,items,created_at,status,total_amount")
    .eq("order_number", orderNumber)
    .maybeSingle();
  if (error) throw error;
  return data ? mapOrderRow(data) : null;
}

export async function insertOrder(
  client: SupabaseClient,
  input: {
    userId: string;
    orderNumber: string;
    items: Array<Record<string, unknown>> | string[];
    totalAmount: number;
    status?: string;
  },
): Promise<{ order: OrderRecord; created: boolean }> {
  const existing = await findOrderByNumber(client, input.orderNumber).catch(() => null);
  if (existing) return { order: existing, created: false };

  const { data, error } = await client
    .from("orders")
    .insert({
      user_id: input.userId,
      order_number: input.orderNumber,
      items: input.items,
      total_amount: input.totalAmount,
      status: input.status ?? "paid",
    })
    .select("id,user_id,order_number,items,created_at,status,total_amount")
    .single();
  if (error) {
    // Unique race: another webhook delivery already inserted this order.
    if (/duplicate|unique/i.test(error.message)) {
      const again = await findOrderByNumber(client, input.orderNumber).catch(() => null);
      if (again) return { order: again, created: false };
    }
    throw error;
  }
  return { order: mapOrderRow(data), created: true };
}

export async function insertBooking(
  client: SupabaseClient,
  input: {
    userId?: string | null;
    clientName: string;
    email: string;
    projectTitle: string;
    packageId: string;
    packageName: string;
    rush: boolean;
    payment: "deposit" | "full";
    quotedPriceCents: number;
    dueTodayCents: number;
    mixNotes?: string;
    editingNotes?: string;
    stemLink: string;
    referenceUrl: string;
    attestation?: AttestationRecord;
    status?: string;
  },
) {
  const { data, error } = await client
    .from("bookings")
    .insert({
      user_id: input.userId || null,
      client_name: input.clientName,
      client_email: input.email,
      project_title: input.projectTitle,
      package_id: input.packageId,
      package_name: input.packageName,
      rush: input.rush,
      payment_option: input.payment,
      quoted_price_cents: input.quotedPriceCents,
      due_today_cents: input.dueTodayCents,
      status: input.status ?? "Awaiting Stems",
      mix_notes: input.mixNotes || null,
      editing_notes: input.editingNotes || null,
      stems_url: input.stemLink || null,
      reference_url: input.referenceUrl || null,
      attestation_hash: input.attestation?.attestation_hash ?? null,
      attested_at: input.attestation?.attested_at ?? null,
      consent_granted: input.attestation?.consent_granted ?? false,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

export async function insertReaction(
  client: SupabaseClient,
  input: {
    userId?: string | null;
    artistName: string;
    trackTitle: string;
    genre: string;
    location: string;
    bio: string;
    handle: string;
    focus: string;
    trackUrl: string;
    consentPublic: boolean;
    email: string;
    attestation?: AttestationRecord;
    mediaAttachments?: unknown[];
    lat?: number | null;
    lng?: number | null;
  },
) {
  const { data, error } = await client
    .from("reactions")
    .insert({
      user_id: input.userId || null,
      artist_name: input.artistName,
      track_title: input.trackTitle,
      genre: input.genre,
      location: input.location,
      location_text: input.location,
      bio: input.bio,
      social_handle: input.handle,
      feedback_focus: input.focus,
      track_url: input.trackUrl || null,
      consent_public: input.consentPublic,
      status: "Queued",
      attestation_hash: input.attestation?.attestation_hash ?? null,
      attested_at: input.attestation?.attested_at ?? null,
      consent_granted: input.attestation?.consent_granted ?? false,
      media_attachments: input.mediaAttachments ?? [],
      lat: input.lat ?? null,
      lng: input.lng ?? null,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

export async function fetchPublishedReleases(client: SupabaseClient): Promise<VaultRelease[]> {
  const select =
    "id,creator_id,title,type,cover_url,release_date,min_tier,is_published,attestation_hash,created_at,is_hidden,hidden_at,deleted_at,tracks(id,release_id,track_number,title,duration_sec,r2_audio_key,waveform_json,allow_offline_download,created_at,deleted_at)";
  const selectCore =
    "id,creator_id,title,type,cover_url,release_date,min_tier,is_published,attestation_hash,created_at,tracks(id,release_id,track_number,title,duration_sec,r2_audio_key,waveform_json,allow_offline_download,created_at)";

  const result = await withOptionalVisibility({
    withVisibility: () =>
      applyPublicVisibilityFilterNoStatus(
        client.from("releases").select(select).eq("is_published", true).order("created_at", {
          ascending: false,
        }),
      ),
    withoutVisibility: () =>
      client.from("releases").select(selectCore).eq("is_published", true).order("created_at", {
        ascending: false,
      }),
  });
  if (result.error) throw new Error(result.error);

  return filterPubliclyVisible(result.data).map((row) => {
    const raw = row as {
      id: string;
      creator_id: string | null;
      title: string;
      type: VaultRelease["type"];
      cover_url: string | null;
      release_date: string | null;
      min_tier: AccountTierId | string;
      is_published: boolean;
      attestation_hash: string | null;
      created_at: string;
      tracks?: Array<{
        id: string;
        release_id: string;
        track_number: number;
        title: string;
        duration_sec: number | null;
        r2_audio_key: string | null;
        waveform_json: unknown;
        allow_offline_download: boolean;
        created_at: string;
        deleted_at?: string | null;
      }> | null;
    };
    const tracks = (raw.tracks ?? []).filter((track) => !track.deleted_at);
    return mapReleaseRow({ ...raw, tracks });
  });
}

function mapReleaseRow(row: {
  id: string;
  creator_id: string | null;
  title: string;
  type: VaultRelease["type"];
  cover_url: string | null;
  release_date: string | null;
  min_tier: AccountTierId | string;
  is_published: boolean;
  attestation_hash: string | null;
  created_at: string;
  tracks?: Array<{
    id: string;
    release_id: string;
    track_number: number;
    title: string;
    duration_sec: number | null;
    r2_audio_key: string | null;
    waveform_json: unknown;
    allow_offline_download: boolean;
    created_at: string;
  }> | null;
}): VaultRelease {
  const tracks: VaultTrack[] = (row.tracks ?? [])
    .map((track) => ({
      id: track.id,
      releaseId: track.release_id,
      trackNumber: track.track_number,
      title: track.title,
      durationSec: track.duration_sec,
      r2AudioKey: track.r2_audio_key,
      waveformJson: track.waveform_json,
      allowOfflineDownload: track.allow_offline_download,
      createdAt: track.created_at,
    }))
    .sort((a, b) => a.trackNumber - b.trackNumber);

  const tier = (["free", "insider", "vip"].includes(String(row.min_tier))
    ? row.min_tier
    : "free") as AccountTierId;

  return {
    id: row.id,
    creatorId: row.creator_id,
    title: row.title,
    type: row.type,
    coverUrl: row.cover_url,
    releaseDate: row.release_date,
    minTier: tier,
    isPublished: row.is_published,
    attestationHash: row.attestation_hash,
    createdAt: row.created_at,
    tracks,
  };
}

export function prefsToEmailFlag(prefs: NotificationPrefs) {
  return notificationsEnabled(prefs);
}
