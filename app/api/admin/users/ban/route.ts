import { writeAuditLog } from "@/lib/audit-log";
import { isOwnerAccount } from "@/lib/auth/permissions";
import { isMasterOwnerEmail } from "@/lib/auth/master-owner";
import { requireAdminSession } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const auth = await requireAdminSession("moderation_users");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const body = (await request.json().catch(() => null)) as {
    userId?: string;
    ban?: boolean;
    reason?: string;
  } | null;

  const userId = body?.userId?.trim();
  if (!userId) return Response.json({ ok: false, error: "userId required." }, { status: 400 });
  if (userId === auth.profile.id) {
    return Response.json({ ok: false, error: "You cannot ban yourself." }, { status: 400 });
  }

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { data: target, error: targetError } = await admin
    .from("profiles")
    .select("id,email,role")
    .eq("id", userId)
    .maybeSingle();
  if (targetError) return Response.json({ ok: false, error: targetError.message }, { status: 500 });
  if (
    target &&
    (isOwnerAccount({ role: target.role }) || isMasterOwnerEmail(target.email))
  ) {
    return Response.json({ ok: false, error: "The owner account cannot be banned." }, { status: 403 });
  }

  const ban = Boolean(body?.ban);
  const { error } = await admin
    .from("profiles")
    .update({
      is_banned: ban,
      banned_reason: ban ? (body?.reason?.trim() || "Banned by admin") : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  await writeAuditLog({
    actor: auth.profile,
    action: ban ? "user.ban" : "user.unban",
    targetType: "profiles",
    targetId: userId,
    after: { banned: ban },
    request,
  });
  return Response.json({ ok: true, banned: ban });
}
