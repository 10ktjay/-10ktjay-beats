import {
  requireAdminSession,
  type AdminAuthResult,
  type AdminProfile,
} from "@/lib/auth/require-admin";
import { canModerateHubSubmissions } from "@/lib/auth/permissions";
import { createAdminClient, createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Owner / admin / moderation_users gate + service-role client for hub
 * submission hide/delete/visibility writes.
 */
export async function requireSubmissionOwnerClient(): Promise<
  | { ok: true; profile: AdminProfile; admin: SupabaseClient }
  | { ok: false; status: number; error: string }
> {
  const auth: AdminAuthResult = await requireAdminSession();
  if (!auth.ok) return auth;

  const access = {
    email: auth.profile.email,
    role: auth.profile.role,
    permissions: auth.profile.permissions,
  };
  if (!canModerateHubSubmissions(access)) {
    return {
      ok: false,
      status: 403,
      error: "Owner, admin, or Moderation permission required to hide or delete submissions.",
    };
  }

  if (!hasServiceRoleKey()) {
    return {
      ok: false,
      status: 503,
      error: "SUPABASE_SERVICE_ROLE_KEY is missing on the server — moderation writes are unavailable.",
    };
  }

  const admin = createServiceRoleClient() ?? createAdminClient();
  if (!admin) {
    return { ok: false, status: 503, error: "Admin database client unavailable." };
  }

  return { ok: true, profile: auth.profile, admin };
}
