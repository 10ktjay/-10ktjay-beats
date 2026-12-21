import {
  isOwnerAccount,
  normalizePermissions,
  normalizeRole,
  serializePermissions,
  type PermissionsMap,
  PERMISSION_KEYS,
} from "@/lib/auth/permissions";
import { isMasterOwnerEmail } from "@/lib/auth/master-owner";
import { writeAuditLog } from "@/lib/audit-log";
import { sendOwnerAlert } from "@/lib/owner-alerts";
import { requireOwnerSession } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";

type TeamUser = {
  id: string;
  email: string;
  displayName: string;
  role: string;
  permissions: PermissionsMap;
  membershipTier: string;
  isBanned: boolean;
  createdAt: string | null;
};

function mapRow(row: {
  id: string;
  email: string | null;
  display_name: string | null;
  role: string | null;
  permissions: unknown;
  membership_tier: string | null;
  is_banned: boolean | null;
  created_at: string | null;
}): TeamUser {
  return {
    id: row.id,
    email: (row.email ?? "").toLowerCase(),
    displayName: row.display_name?.trim() || (row.email ?? "").split("@")[0] || "User",
    role: normalizeRole(row.role),
    permissions: normalizePermissions(row.permissions),
    membershipTier: (row.membership_tier ?? "free").toLowerCase(),
    isBanned: Boolean(row.is_banned),
    createdAt: row.created_at,
  };
}

export async function GET(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const q = new URL(request.url).searchParams.get("q")?.trim().toLowerCase() ?? "";

  const { data, error } = await admin
    .from("profiles")
    .select("id,email,display_name,role,permissions,membership_tier,is_banned,created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  let users = (data ?? []).map(mapRow);
  if (q) {
    users = users.filter(
      (row) =>
        row.email.includes(q) ||
        row.displayName.toLowerCase().includes(q) ||
        row.role.includes(q),
    );
  }

  return Response.json({ ok: true, users });
}

type PatchBody = {
  userId?: string;
  action?: "promote" | "revoke" | "permissions";
  permissions?: Partial<Record<string, boolean>>;
};

export async function PATCH(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as PatchBody | null;
  const userId = body?.userId?.trim();
  const action = body?.action;
  if (!userId || !action) {
    return Response.json({ ok: false, error: "userId and action are required." }, { status: 400 });
  }

  if (userId === auth.profile.id) {
    return Response.json({ ok: false, error: "Cannot change your own role or permissions here." }, { status: 400 });
  }

  const { data: target, error: loadError } = await admin
    .from("profiles")
    .select("id,email,display_name,role,permissions,membership_tier,is_banned,created_at")
    .eq("id", userId)
    .maybeSingle();

  if (loadError) return Response.json({ ok: false, error: loadError.message }, { status: 500 });
  if (!target) return Response.json({ ok: false, error: "Profile not found." }, { status: 404 });

  const targetRole = normalizeRole(target.role);
  if (targetRole === "owner" || isOwnerAccount({ role: target.role }) || isMasterOwnerEmail(target.email)) {
    return Response.json({ ok: false, error: "Cannot modify the owner account." }, { status: 403 });
  }

  if (action === "promote") {
    const { data, error } = await admin
      .from("profiles")
      .update({
        role: "admin",
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId)
      .select("id,email,display_name,role,permissions,membership_tier,is_banned,created_at")
      .single();
    if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    await writeAuditLog({
      actor: auth.profile,
      action: "team.promote",
      targetType: "profiles",
      targetId: userId,
      before: { role: target.role },
      after: { role: "admin" },
      request,
    });
    await sendOwnerAlert({
      kind: "role_change",
      subject: "Team member promoted",
      text: `${auth.profile.email} promoted ${target.email || userId} to admin.`,
    });
    return Response.json({ ok: true, user: mapRow(data), message: "Promoted to Admin." });
  }

  if (action === "revoke") {
    const empty = serializePermissions({});
    const { data, error } = await admin
      .from("profiles")
      .update({
        role: "user",
        permissions: empty,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId)
      .select("id,email,display_name,role,permissions,membership_tier,is_banned,created_at")
      .single();
    if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    await writeAuditLog({
      actor: auth.profile,
      action: "team.revoke",
      targetType: "profiles",
      targetId: userId,
      before: { role: target.role },
      after: { role: "user" },
      request,
    });
    await sendOwnerAlert({
      kind: "role_change",
      subject: "Admin access revoked",
      text: `${auth.profile.email} revoked admin access for ${target.email || userId}.`,
    });
    return Response.json({ ok: true, user: mapRow(data), message: "Admin revoked." });
  }

  if (action === "permissions") {
    const next: PermissionsMap = {};
    const incoming = body?.permissions ?? {};
    for (const key of PERMISSION_KEYS) {
      if (incoming[key] === true) next[key] = true;
    }
    const serialized = serializePermissions(next);
    const hasAny = PERMISSION_KEYS.some((key) => serialized[key]);
    const { data, error } = await admin
      .from("profiles")
      .update({
        role: hasAny ? "admin" : "user",
        permissions: serialized,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId)
      .select("id,email,display_name,role,permissions,membership_tier,is_banned,created_at")
      .single();
    if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    await writeAuditLog({
      actor: auth.profile,
      action: "team.permissions",
      targetType: "profiles",
      targetId: userId,
      before: { role: target.role },
      after: { role: data.role, permissions: serialized },
      request,
    });
    return Response.json({ ok: true, user: mapRow(data), message: "Saved!" });
  }

  return Response.json({ ok: false, error: "Unknown action." }, { status: 400 });
}
