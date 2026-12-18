import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  HistoryEvent,
  HistoryKind,
  MixBooking,
  OrderRecord,
  ReactSubmission,
} from "@/lib/account-data";
import type { Beat } from "@/lib/types";
import {
  mapActivityRow,
  mapBeatRow,
  mapBookingRow,
  mapOrderRow,
  mapProfileToUser,
  mapReactionRow,
} from "@/lib/supabase/mappers";
import { mapActivityCategory, notificationsEnabled, type ProfilePatch } from "@/lib/supabase/types";
import type { AuthUser } from "@/lib/auth-types";
import type { NotificationPrefs } from "@/lib/account-data";

export async function fetchBeats(client: SupabaseClient): Promise<Beat[]> {
  const { data, error } = await client
    .from("beats")
    .select(
      "id,title,slug,genre,mood,bpm,key,created_at,price_basic,price_premium,price_exclusive,cover_url,preview_url",
    )
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapBeatRow);
}

export async function fetchProfile(client: SupabaseClient, userId: string): Promise<AuthUser | null> {
  const { data, error } = await client
    .from("profiles")
    .select("id,display_name,email,daw,membership_tier,email_notifications,created_at,updated_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data ? mapProfileToUser(data) : null;
}

export async function upsertProfile(
  client: SupabaseClient,
  userId: string,
  patch: ProfilePatch & { email?: string },
) {
  const { data, error } = await client
    .from("profiles")
    .upsert(
      {
        id: userId,
        ...patch,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    )
    .select("id,display_name,email,daw,membership_tier,email_notifications,created_at,updated_at")
    .single();
  if (error) throw error;
  return mapProfileToUser(data);
}

export async function updateProfileRow(
  client: SupabaseClient,
  userId: string,
  patch: ProfilePatch,
) {
  const { data, error } = await client
    .from("profiles")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", userId)
    .select("id,display_name,email,daw,membership_tier,email_notifications,created_at,updated_at")
    .single();
  if (error) throw error;
  return mapProfileToUser(data);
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
      "id,user_id,client_name,project_title,package_name,rush,status,created_at,reference_url,stems_url,mix_notes,client_email,payment_option",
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
  const { data, error } = await client
    .from("reactions")
    .select(
      "id,user_id,artist_name,track_title,genre,location,bio,track_url,status,created_at,social_handle,consent_public,feedback_focus",
    )
    .eq("consent_public", true)
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) throw error;
  return (data ?? []).map(mapReactionRow);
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

export async function insertOrder(
  client: SupabaseClient,
  input: {
    userId: string;
    orderNumber: string;
    items: Array<Record<string, unknown>> | string[];
    totalAmount: number;
    status?: string;
  },
) {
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
  if (error) throw error;
  return mapOrderRow(data);
}

export async function insertBooking(
  client: SupabaseClient,
  input: {
    userId?: string | null;
    clientName: string;
    email: string;
    projectTitle: string;
    packageName: string;
    rush: boolean;
    payment: "deposit" | "full";
    notes: string;
    stemLink: string;
    referenceUrl: string;
  },
) {
  const { data, error } = await client
    .from("bookings")
    .insert({
      user_id: input.userId || null,
      client_name: input.clientName,
      client_email: input.email,
      project_title: input.projectTitle,
      package_name: input.packageName,
      rush: input.rush,
      payment_option: input.payment,
      status: "Awaiting Stems",
      mix_notes: input.notes || null,
      stems_url: input.stemLink || null,
      reference_url: input.referenceUrl || null,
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
      bio: input.bio,
      social_handle: input.handle,
      feedback_focus: input.focus,
      track_url: input.trackUrl || null,
      consent_public: input.consentPublic,
      status: "Queued",
    })
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

export function prefsToEmailFlag(prefs: NotificationPrefs) {
  return notificationsEnabled(prefs);
}
