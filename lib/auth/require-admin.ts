import type { PermissionKey } from "@/lib/auth/permissions";
import {
  hasAnyAdminAccess,
  hasPermission,
  isOwnerAccount,
  normalizePermissions,
  normalizeRole,
} from "@/lib/auth/permissions";
import { isMasterOwnerEmail } from "@/lib/auth/master-owner";
import { noteFailedAdminAuth } from "@/lib/owner-alerts";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";
import { headers } from "next/headers";

export type AdminProfile = {
  id: string;
  email: string;
  displayName: string;
  permissions: ReturnType<typeof normalizePermissions>;
  isBanned: boolean;
  bannedReason: string | null;
  membershipTier: string;
  role: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
};

export type AdminAuthResult =
  | { ok: true; profile: AdminProfile }
  | { ok: false; status: number; error: string };

async function loadProfile(userId: string, emailFallback: string): Promise<AdminProfile | null> {
  const admin = createAdminClient();
  const client = admin ?? (await createClientOrNull());
  if (!client) return null;

  const { data, error } = await client
    .from("profiles")
    .select(
      "id,email,display_name,permissions,is_banned,banned_reason,membership_tier,role,stripe_customer_id,stripe_subscription_id",
    )
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) {
    return {
      id: userId,
      email: emailFallback,
      displayName: emailFallback.split("@")[0] || "Admin",
      permissions: {},
      isBanned: false,
      bannedReason: null,
      membershipTier: "free",
      role: "user",
      stripeCustomerId: null,
      stripeSubscriptionId: null,
    };
  }

  return {
    id: data.id,
    email: (data.email ?? emailFallback).toLowerCase(),
    displayName: data.display_name?.trim() || (data.email ?? emailFallback).split("@")[0] || "Admin",
    permissions: normalizePermissions(data.permissions),
    isBanned: Boolean(data.is_banned),
    bannedReason: data.banned_reason ?? null,
    membershipTier: (data.membership_tier ?? "free").toLowerCase(),
    role: normalizeRole(data.role),
    stripeCustomerId: data.stripe_customer_id ?? null,
    stripeSubscriptionId: data.stripe_subscription_id ?? null,
  };
}

function accessOf(profile: AdminProfile) {
  return {
    email: profile.email,
    role: profile.role,
    permissions: profile.permissions,
  };
}

async function deny(status: number, error: string): Promise<AdminAuthResult> {
  if (status === 401 || status === 403) {
    try {
      const h = await headers();
      void noteFailedAdminAuth(new Request("https://studio.local/", { headers: h }), error);
    } catch {
      void noteFailedAdminAuth(undefined, error);
    }
  }
  return { ok: false, status, error };
}

export async function requireAdminSession(permission?: PermissionKey): Promise<AdminAuthResult> {
  const supabase = await createClientOrNull();
  if (!supabase) {
    return { ok: false, status: 503, error: "Auth is not configured." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return deny(401, "Sign in required.");
  }

  const profile = await loadProfile(user.id, user.email ?? "");
  if (!profile) {
    return { ok: false, status: 503, error: "Could not load profile." };
  }

  // Authorization identity is the Auth user, not the editable profiles.email column.
  const authEmail = (user.email ?? "").toLowerCase();
  profile.email = authEmail;
  if (isMasterOwnerEmail(authEmail)) {
    profile.role = "owner";
  }

  if (profile.isBanned && !isMasterOwnerEmail(authEmail)) {
    return deny(403, profile.bannedReason || "This account is banned.");
  }

  const access = accessOf(profile);

  // Owner is unrestricted. Role is not client-writable; JWT email covers the master owner before the SQL role bootstrap.
  if (isOwnerAccount(access)) {
    return { ok: true, profile };
  }

  if (permission) {
    if (!hasPermission(access, permission)) {
      return deny(403, "Missing permission.");
    }
  } else if (!hasAnyAdminAccess(access)) {
    return deny(403, "Admin access required.");
  }

  return { ok: true, profile };
}

/** Require at least one of the listed permissions (owner always passes). */
export async function requireAnyPermission(permissions: PermissionKey[]): Promise<AdminAuthResult> {
  const auth = await requireAdminSession();
  if (!auth.ok) return auth;
  const access = accessOf(auth.profile);
  if (isOwnerAccount(access)) return auth;
  if (permissions.some((key) => hasPermission(access, key))) return auth;
  return deny(403, "Missing permission.");
}

/** Strict gate for owner-only actions (Team & Permissions, never grantable). */
export async function requireOwnerSession(): Promise<AdminAuthResult> {
  const auth = await requireAdminSession();
  if (!auth.ok) return auth;
  if (!isOwnerAccount({ role: auth.profile.role })) {
    return deny(403, "Owner access required.");
  }
  return auth;
}

/** @deprecated Prefer requireOwnerSession or permission-scoped requireAdminSession. */
export async function requireMasterOwnerSession(): Promise<AdminAuthResult> {
  return requireOwnerSession();
}

export async function requireUserNotBanned(): Promise<AdminAuthResult | { ok: true; userId: string | null; email: string }> {
  const supabase = await createClientOrNull();
  if (!supabase) {
    return { ok: true, userId: null, email: "" };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: true, userId: null, email: "" };
  }

  const profile = await loadProfile(user.id, user.email ?? "");
  if (profile?.isBanned) {
    return { ok: false, status: 403, error: profile.bannedReason || "This account is banned." };
  }

  return { ok: true, userId: user.id, email: (user.email ?? "").toLowerCase() };
}
