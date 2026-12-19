import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/supabase/config";

/** Server-only client for webhooks. Prefers service role; falls back to publishable key. */
export function createAdminClient(): SupabaseClient | null {
  const env = getSupabaseEnv();
  if (!env) return null;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return createClient(env.url, serviceRole || env.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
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
