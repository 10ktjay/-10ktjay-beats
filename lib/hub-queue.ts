import type { SupabaseClient } from "@supabase/supabase-js";

export async function reactionQueuePosition(admin: SupabaseClient, createdAt?: string | null) {
  let query = admin
    .from("reactions")
    .select("id", { count: "exact", head: true })
    .is("completed_at", null)
    .not("status", "ilike", "%complete%");
  if (createdAt) query = query.lt("created_at", createdAt);
  const { count } = await query;
  return (count ?? 0) + 1;
}

export async function qaQueuePosition(admin: SupabaseClient, createdAt?: string | null) {
  let query = admin.from("qa_questions").select("id", { count: "exact", head: true }).eq("status", "pending");
  if (createdAt) query = query.lt("created_at", createdAt);
  const { count } = await query;
  return (count ?? 0) + 1;
}

export async function storyQueuePosition(admin: SupabaseClient, createdAt?: string | null) {
  let query = admin.from("anonymous_stories").select("id", { count: "exact", head: true }).eq("status", "pending");
  if (createdAt) query = query.lt("created_at", createdAt);
  const { count } = await query;
  return (count ?? 0) + 1;
}

export function queueReceiptMessage(kind: string, position: number, id: string) {
  const short = id.slice(0, 8).toUpperCase();
  return `You're #${position} in line · ${kind} receipt ${short}`;
}
