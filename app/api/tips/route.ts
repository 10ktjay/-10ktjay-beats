import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

/** Public paid shoutouts (owner-hidden tips are excluded). */
export async function GET() {
  const client =
    createServiceRoleClient() ?? createAdminClient() ?? (await createClientOrNull());
  if (!client) return Response.json({ ok: true, tips: [], totalCents: 0 });

  const { data, error } = await client
    .from("donations")
    .select("id,amount_cents,donor_name,message,created_at")
    .eq("status", "paid")
    .eq("shoutout_public", true)
    .eq("shoutout_hidden", false)
    .order("created_at", { ascending: false })
    .limit(40);

  if (error) {
    console.error("[tips:public]", error.message);
    return Response.json({ ok: true, tips: [], totalCents: 0 });
  }

  return Response.json({
    ok: true,
    tips: (data ?? []).map((row) => ({
      id: row.id,
      amountCents: row.amount_cents,
      name: row.donor_name || "Anonymous",
      message: row.message || null,
      createdAt: row.created_at,
    })),
  });
}
