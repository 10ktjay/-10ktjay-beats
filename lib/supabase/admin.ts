import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/supabase/config";

/**
 * Service-role client. Returns null when the service-role key is missing
 * so callers cannot silently fall back to the public anon key.
 */
export function createAdminClient(): SupabaseClient | null {
  return createServiceRoleClient();
}

/** Strict service-role client — required for owner desk writes that must bypass RLS. */
export function createServiceRoleClient(): SupabaseClient | null {
  const env = getSupabaseEnv();
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!env || !serviceRole) return null;
  return createClient(env.url, serviceRole, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function hasServiceRoleKey() {
  return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}
