import { requireAdminSession } from "@/lib/auth/require-admin";
import { normalizePermissions } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const auth = await requireAdminSession("moderation_users");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { data, error } = await admin
    .from("profiles")
    .select(
      "id,email,display_name,role,membership_tier,is_banned,banned_reason,permissions,stripe_subscription_id,created_at",
    )
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }

  const users = (data ?? []).map((row) => ({
    id: row.id,
    email: row.email ?? "",
    displayName: row.display_name ?? "",
    role: row.role ?? "user",
    membershipTier: row.membership_tier ?? "free",
    isBanned: Boolean(row.is_banned),
    bannedReason: row.banned_reason ?? null,
    permissions: normalizePermissions(row.permissions),
    stripeSubscriptionId: row.stripe_subscription_id ?? null,
    createdAt: row.created_at,
  }));

  return Response.json({ ok: true, users });
}
