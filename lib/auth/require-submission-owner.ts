import { requireMasterOwnerSession, type AdminAuthResult, type AdminProfile } from "@/lib/auth/require-admin";
import { createAdminClient, createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Strict Master Owner gate + service-role client for submission moderation writes. */
export async function requireSubmissionOwnerClient(): Promise<
  | { ok: true; profile: AdminProfile; admin: SupabaseClient }
  | { ok: false; status: number; error: string }
> {
  const auth: AdminAuthResult = await requireMasterOwnerSession();
  if (!auth.ok) return auth;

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
