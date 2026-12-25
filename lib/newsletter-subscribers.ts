import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";

export type SubscriberRow = {
  id: string;
  email: string;
  offer: string | null;
  unsubscribed: boolean;
  unsubscribed_at: string | null;
  unsubscribe_token: string;
  created_at: string;
};

function adminDb(): SupabaseClient | null {
  return createServiceRoleClient() ?? createAdminClient();
}

export async function upsertSubscriber(email: string, offer?: string) {
  const db = adminDb();
  if (!db) return { ok: false as const, error: "Subscriber storage is not configured." };

  const normalized = email.trim().toLowerCase();
  const { data: existing } = await db
    .from("subscribers")
    .select("id,unsubscribed")
    .eq("email", normalized)
    .maybeSingle();

  if (existing?.id) {
    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (offer) patch.offer = offer;
    // Re-subscribe if they sign up again after unsubscribing.
    if (existing.unsubscribed) {
      patch.unsubscribed = false;
      patch.unsubscribed_at = null;
    }
    const { error } = await db.from("subscribers").update(patch).eq("id", existing.id);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  }

  const { error } = await db.from("subscribers").insert({
    email: normalized,
    offer: offer || null,
    unsubscribed: false,
  });
  if (error) return { ok: false as const, error: error.message };
  return { ok: true as const };
}

/** Community list lock-in: detect current subscribers so we skip a second welcome email. */
export async function lockInSubscriber(email: string, offer = "community-lock-in") {
  const db = adminDb();
  if (!db) return { ok: false as const, error: "Subscriber storage is not configured." };

  const normalized = email.trim().toLowerCase();
  const { data: existing, error: readError } = await db
    .from("subscribers")
    .select("id,unsubscribed")
    .eq("email", normalized)
    .maybeSingle();
  if (readError) return { ok: false as const, error: readError.message };

  if (existing?.id) {
    if (!existing.unsubscribed) {
      return { ok: true as const, alreadyLockedIn: true as const };
    }
    const { error } = await db
      .from("subscribers")
      .update({
        unsubscribed: false,
        unsubscribed_at: null,
        offer,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const, alreadyLockedIn: false as const };
  }

  const { error } = await db.from("subscribers").insert({
    email: normalized,
    offer,
    unsubscribed: false,
  });
  if (error) {
    if (/duplicate|unique/i.test(error.message)) {
      return { ok: true as const, alreadyLockedIn: true as const };
    }
    return { ok: false as const, error: error.message };
  }
  return { ok: true as const, alreadyLockedIn: false as const };
}

export async function listSubscribers(options?: { includeUnsubscribed?: boolean }) {
  const db = adminDb();
  if (!db) return { ok: false as const, error: "Subscriber storage is not configured.", rows: [] as SubscriberRow[] };

  let query = db
    .from("subscribers")
    .select("id,email,offer,unsubscribed,unsubscribed_at,unsubscribe_token,created_at")
    .order("created_at", { ascending: false });

  if (!options?.includeUnsubscribed) {
    query = query.eq("unsubscribed", false);
  }

  const { data, error } = await query.limit(5000);
  if (error) return { ok: false as const, error: error.message, rows: [] as SubscriberRow[] };
  return { ok: true as const, rows: (data ?? []) as SubscriberRow[] };
}

export async function countActiveSubscribers() {
  const db = adminDb();
  if (!db) return { ok: false as const, error: "Subscriber storage is not configured.", count: 0 };
  const { count, error } = await db
    .from("subscribers")
    .select("id", { count: "exact", head: true })
    .eq("unsubscribed", false);
  if (error) return { ok: false as const, error: error.message, count: 0 };
  return { ok: true as const, count: count ?? 0 };
}

export async function markUnsubscribedByToken(token: string) {
  const db = adminDb();
  if (!db) return { ok: false as const, error: "Subscriber storage is not configured." };
  const cleaned = token.trim();
  if (!/^[0-9a-f-]{36}$/i.test(cleaned)) {
    return { ok: false as const, error: "Invalid unsubscribe link." };
  }

  const { data, error } = await db
    .from("subscribers")
    .update({
      unsubscribed: true,
      unsubscribed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("unsubscribe_token", cleaned)
    .select("id,email")
    .maybeSingle();

  if (error) return { ok: false as const, error: error.message };
  if (!data) return { ok: false as const, error: "Subscriber not found." };
  return { ok: true as const, email: String(data.email) };
}

export function subscribersToCsv(rows: SubscriberRow[]) {
  const header = ["email", "offer", "unsubscribed", "created_at", "unsubscribed_at"];
  const lines = [header.join(",")];
  for (const row of rows) {
    const cells = [
      row.email,
      row.offer ?? "",
      row.unsubscribed ? "true" : "false",
      row.created_at ?? "",
      row.unsubscribed_at ?? "",
    ].map((cell) => {
      const value = String(cell);
      if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
      return value;
    });
    lines.push(cells.join(","));
  }
  return `${lines.join("\n")}\n`;
}
