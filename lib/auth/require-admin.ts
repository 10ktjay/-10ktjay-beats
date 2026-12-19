import type { PermissionKey } from "@/lib/auth/permissions";
import {
  hasAnyAdminAccess,
  hasPermission,
  isOwnerAccount,
  normalizePermissions,
} from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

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
    role: data.role ?? "user",
    stripeCustomerId: data.stripe_customer_id ?? null,
    stripeSubscriptionId: data.stripe_subscription_id ?? null,
  };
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
    return { ok: false, status: 401, error: "Sign in required." };
  }

  const profile = await loadProfile(user.id, user.email ?? "");
  if (!profile) {
    return { ok: false, status: 503, error: "Could not load profile." };
  }

  if (profile.isBanned) {
    return { ok: false, status: 403, error: profile.bannedReason || "This account is banned." };
  }

  if (permission) {
    if (!hasPermission({ email: profile.email, permissions: profile.permissions }, permission)) {
      return { ok: false, status: 403, error: "Missing permission." };
    }
  } else if (!hasAnyAdminAccess({ email: profile.email, permissions: profile.permissions })) {
    return { ok: false, status: 403, error: "Admin access required." };
  }

  return { ok: true, profile };
}

/** Strict gate for Media Previews / A/B demo uploads. */
export async function requireMasterOwnerSession(): Promise<AdminAuthResult> {
  const auth = await requireAdminSession();
  if (!auth.ok) return auth;
  if (!isOwnerAccount({ email: auth.profile.email, role: auth.profile.role })) {
    return { ok: false, status: 403, error: "Master Owner access required." };
  }
  return auth;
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
