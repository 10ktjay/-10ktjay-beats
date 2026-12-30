import type { SupabaseClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { hasPermission, type PermissionKey } from "@/lib/auth/permissions";
import { requireAdminSession, requireAnyPermission, type AdminProfile } from "@/lib/auth/require-admin";
import { enforceRateLimit } from "@/lib/rate-limit";
import { authorizeOrder, loadRelated, requestToken, toAdminView, toOrderView, type OrderAccess } from "@/lib/studio/orders";
import { fail, logError } from "@/lib/studio/server-config";
import type { StudioOrderRow } from "@/lib/studio/types";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export type IdCtx = { params: Promise<{ id: string }> };
export type Body = Record<string, unknown>;

export async function readBody(request: Request): Promise<Body> {
  const body = await request.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Body) : {};
}

export const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

export async function guarded(label: string, run: () => Promise<Response>) {
  await connection();
  return run().catch((err) => {
    logError(label, err);
    return fail("Something went wrong. Try again in a moment.", 500);
  });
}

/** Same 404 for missing and forbidden orders, so ids cannot be probed. */
export function withOrder(
  request: Request,
  id: string | Promise<{ id: string }>,
  run: (ctx: OrderAccess & { admin: SupabaseClient }) => Promise<Response>,
  bucket = "studio-order",
) {
  return guarded(bucket, async () => {
    const limited = enforceRateLimit(request, bucket, 120, 10 * 60 * 1000);
    if (limited) return limited;
    const admin = createServiceRoleClient();
    if (!admin) return fail("Bookings are unavailable right now.", 503);
    const orderId = typeof id === "string" ? id : (await id).id;
    const access = await authorizeOrder(admin, orderId, requestToken(request));
    if (!access) return fail("Booking not found. Sign in or use the link in your confirmation email.", 404);
    return run({ ...access, admin });
  });
}

export function withAdmin(
  permission: PermissionKey | PermissionKey[],
  run: (ctx: { admin: SupabaseClient; profile: AdminProfile }) => Promise<Response>,
) {
  return guarded("admin", async () => {
    const auth = Array.isArray(permission) ? await requireAnyPermission(permission) : await requireAdminSession(permission);
    if (!auth.ok) return fail(auth.error, auth.status);
    const admin = createServiceRoleClient();
    if (!admin) return fail("Admin client unavailable.", 503);
    return run({ admin, profile: auth.profile });
  });
}

export function can(profile: AdminProfile, permission: PermissionKey) {
  return hasPermission({ email: profile.email, role: profile.role, permissions: profile.permissions }, permission);
}

export async function clientView(admin: SupabaseClient, order: StudioOrderRow, token: string | null) {
  return toOrderView(order, await loadRelated(admin, [order.order_id]), token);
}

export async function adminView(admin: SupabaseClient, order: StudioOrderRow) {
  return toAdminView(admin, order, await loadRelated(admin, [order.order_id]));
}

export function isActive(order: StudioOrderRow) {
  return order.payment_status === "deposit_paid" || order.payment_status === "paid_in_full";
}

export function noteSeconds(value: unknown) {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 0 && n <= 24 * 3600 ? n : null;
}
