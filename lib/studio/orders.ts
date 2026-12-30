import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import { sessionEvent } from "@/lib/studio/calendar";
import { AGREEMENT_TITLE, RETENTION_DAYS } from "@/lib/studio/config";
import { logError, tokenSecret } from "@/lib/studio/server-config";
import type { AdminOrderView, AgreementReceipt, ClientPrefs, CustomInvoiceStatus, OrderCustomInvoiceSummary, OrderGroup, OrderView, RevisionNote, StudioOrderRow } from "@/lib/studio/types";
import { getSupabaseEnv } from "@/lib/supabase/config";
import { createClientOrNull } from "@/utils/supabase/server";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function signOrderToken(secret: string, order: Pick<StudioOrderRow, "order_id" | "token_nonce">) {
  return createHmac("sha256", secret).update(`studio-order:v1:${order.order_id}:${order.token_nonce}`).digest("base64url");
}

export function verifyOrderToken(secret: string, order: Pick<StudioOrderRow, "order_id" | "token_nonce">, token: string | null | undefined) {
  if (!token || token.length > 100) return false;
  const expected = Buffer.from(signOrderToken(secret, order));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function orderToken(admin: SupabaseClient, order: StudioOrderRow) {
  return signOrderToken(await tokenSecret(admin), order);
}

const q = (token?: string | null) => (token ? `?t=${encodeURIComponent(token)}` : "");

export function orderPath(id: string, token?: string | null, extra?: Record<string, string>) {
  const params = new URLSearchParams();
  if (token) params.set("t", token);
  for (const [k, v] of Object.entries(extra ?? {})) params.set(k, v);
  const query = params.toString();
  return `/bookings/${id}${query ? `?${query}` : ""}`;
}

export function icsPath(id: string, token?: string | null) {
  return `/api/calendar/ics?order=${id}${token ? `&t=${encodeURIComponent(token)}` : ""}`;
}

export function downloadPath(id: string, token?: string | null) {
  return `/api/studio/orders/${id}/download${q(token)}`;
}

export async function orderLinks(admin: SupabaseClient, order: StudioOrderRow) {
  const site = getConfiguredSiteUrl();
  const token = await orderToken(admin, order);
  return {
    token,
    order: `${site}${orderPath(order.order_id, token)}`,
    pay: `${site}${orderPath(order.order_id, token, { pay: "1" })}`,
    ics: `${site}${icsPath(order.order_id, token)}`,
    download: `${site}${downloadPath(order.order_id, token)}`,
    profile: `${site}/bookings`,
    admin: `${site}/admin?tab=orders&booking=${order.order_id}`,
  };
}

export function balanceCents(order: StudioOrderRow) {
  if (order.payment_status !== "deposit_paid") return 0;
  return Math.max(0, order.total_cents - order.amount_paid_cents);
}

export function orderEvent(order: StudioOrderRow) {
  if (!order.session_start || !order.session_end) return null;
  return sessionEvent({
    orderId: order.order_id,
    projectTitle: order.project_title,
    packageName: order.package_name,
    start: order.session_start,
    end: order.session_end,
    timezone: order.timezone,
    meetingNeeded: order.meeting_needed,
    meetingPlatform: order.meeting_platform,
    meetingUrl: order.meeting_url,
    meetingNote: order.meeting_note,
    sequence: order.calendar_sequence,
    cancelled: order.payment_status === "cancelled",
  });
}

export async function getOrder(admin: SupabaseClient, id: string): Promise<StudioOrderRow | null> {
  if (!UUID_RE.test(id)) return null;
  const { data, error } = await admin.from("studio_orders").select("*").eq("order_id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as StudioOrderRow | null) ?? null;
}

/** Why a plain status edit must be refused, or null when it is allowed. */
export async function bookingStatusBlock(admin: SupabaseClient, id: string, status: string) {
  const order = await getOrder(admin, id);
  if (!order) return null;
  const cancelling = /cancel/i.test(status);
  if (order.payment_status === "cancelled") return cancelling ? null : "This booking was cancelled and cannot be reopened.";
  return cancelling ? "Cancel this booking from Admin → Studio Booking → Calendar so its time slot is freed and the client is notified." : null;
}

/** Conditional update. Returns the updated row, or null when the guard did not match. */
export async function updateOrder(
  admin: SupabaseClient,
  id: string,
  patch: Partial<StudioOrderRow>,
  guard: Record<string, string | number | null> = {},
): Promise<StudioOrderRow | null> {
  let query = admin.from("studio_orders").update({ ...patch, updated_at: new Date().toISOString() }).eq("order_id", id);
  for (const [key, value] of Object.entries(guard)) query = value === null ? query.is(key, null) : query.eq(key, value);
  const { data, error } = await query.select("*");
  if (error) throw new Error(error.message);
  return ((data ?? [])[0] as StudioOrderRow | undefined) ?? null;
}

/* ---------- Viewer identity ---------- */

export type Viewer = { userId: string; email: string; verified: boolean; name: string };

let autoconfirmCache: { value: boolean; at: number } | null = null;

/** With Supabase autoconfirm on, email_confirmed_at proves nothing. */
async function autoconfirmEnabled() {
  if (autoconfirmCache && Date.now() - autoconfirmCache.at < 10 * 60_000) return autoconfirmCache.value;
  const env = getSupabaseEnv();
  if (!env) return true;
  try {
    const res = await fetch(`${env.url}/auth/v1/settings`, {
      headers: { apikey: env.publishableKey },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return true;
    const body = (await res.json()) as { mailer_autoconfirm?: boolean };
    autoconfirmCache = { value: body.mailer_autoconfirm !== false, at: Date.now() };
    return autoconfirmCache.value;
  } catch {
    return true;
  }
}

export async function isVerifiedUser(user: User) {
  if (!user.email || !user.email_confirmed_at || user.is_anonymous) return false;
  const provider = String(user.app_metadata?.provider ?? "email");
  if (provider !== "email") return true;
  return !(await autoconfirmEnabled());
}

export async function getViewer(admin: SupabaseClient): Promise<Viewer | null> {
  const supabase = await createClientOrNull();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await admin.from("profiles").select("display_name,is_banned").eq("id", user.id).maybeSingle();
  if (profile?.is_banned) return null;
  const email = (user.email ?? "").trim().toLowerCase();
  return { userId: user.id, email, verified: await isVerifiedUser(user), name: String(profile?.display_name ?? "") || email };
}

/** Attach guest orders to the account whose verified Auth email matches. */
export async function claimGuestOrders(admin: SupabaseClient, viewer: Viewer) {
  if (!viewer.verified || !viewer.email) return 0;
  const { data, error } = await admin
    .from("studio_orders")
    .update({ user_id: viewer.userId, updated_at: new Date().toISOString() })
    .eq("client_email", viewer.email)
    .is("user_id", null)
    .select("order_id");
  if (error) {
    logError("claim", error.message);
    return 0;
  }
  const ids = (data ?? []).map((row) => String(row.order_id));
  if (ids.length) {
    await Promise.all([
      admin.from("bookings").update({ user_id: viewer.userId }).in("id", ids).is("user_id", null),
      admin.from("studio_custom_invoices").update({ user_id: viewer.userId }).in("order_id", ids).is("user_id", null),
    ]);
  }
  return ids.length;
}

export type OrderAccess = { order: StudioOrderRow; token: string | null; viewer: Viewer | null };

export async function authorizeOrder(admin: SupabaseClient, id: string, token: string | null | undefined): Promise<OrderAccess | null> {
  const order = await getOrder(admin, id);
  if (!order) return null;
  if (token && verifyOrderToken(await tokenSecret(admin), order, token)) {
    return { order, token, viewer: null };
  }
  const viewer = await getViewer(admin);
  if (!viewer) return null;
  if (order.user_id === viewer.userId) return { order, token: null, viewer };
  if (!order.user_id && viewer.verified && order.client_email === viewer.email) {
    await claimGuestOrders(admin, viewer);
    const fresh = await getOrder(admin, id);
    if (fresh?.user_id === viewer.userId) return { order: fresh, token: null, viewer };
  }
  return null;
}

export function requestToken(request: Request) {
  return request.headers.get("x-order-token") || new URL(request.url).searchParams.get("t");
}

/* ---------- Views ---------- */

export function mapNote(row: Record<string, unknown>): RevisionNote {
  return {
    id: String(row.id),
    authorRole: row.author_role === "admin" ? "admin" : "client",
    authorName: String(row.author_name ?? ""),
    timestampSeconds: Number(row.timestamp_seconds ?? 0),
    text: String(row.note_text ?? ""),
    resolved: row.resolved === true,
    submitted: Boolean(row.submitted_at),
    round: row.round == null ? null : Number(row.round),
    createdAt: String(row.created_at),
  };
}

export function retentionUntil(order: StudioOrderRow) {
  if (!order.paid_in_full_at) return null;
  return new Date(Date.parse(order.paid_in_full_at) + RETENTION_DAYS * 86400_000).toISOString();
}

function groupFor(order: StudioOrderRow, status: string, customInvoice?: OrderCustomInvoiceSummary | null): OrderGroup {
  if (order.payment_status === "cancelled") return "cancelled";
  if (order.payment_status === "pending") {
    return customInvoice?.status === "sent" ? "action" : "pending";
  }
  if (order.payment_status === "deposit_paid" && (order.preview_file_key || order.balance_link_sent_at || customInvoice)) return "action";
  if (order.payment_status === "paid_in_full" && (order.final_file_key || /deliver|complete/i.test(status))) return "completed";
  return "active";
}

type Related = {
  status: Map<string, string>;
  notes: Map<string, RevisionNote[]>;
  receipts: Map<string, AgreementReceipt>;
  customInvoices: Map<string, OrderCustomInvoiceSummary>;
};

export async function loadRelated(admin: SupabaseClient, ids: string[]): Promise<Related> {
  const related: Related = { status: new Map(), notes: new Map(), receipts: new Map(), customInvoices: new Map() };
  if (!ids.length) return related;
  const [bookings, notes, receipts, agreements, invoices] = await Promise.all([
    admin.from("bookings").select("id,status").in("id", ids),
    admin.from("revision_notes").select("*").in("order_id", ids).order("created_at", { ascending: true }),
    admin.from("agreement_acceptances").select("*").in("order_id", ids),
    admin.from("service_agreements").select("version,title"),
    admin
      .from("studio_custom_invoices")
      .select("id,order_id,invoice_number,status,description,notes,due_date,turnaround_note,linked_booking_id,initial_due_cents,checkout_expires_at")
      .in("order_id", ids),
  ]);
  for (const row of bookings.data ?? []) related.status.set(String(row.id), String(row.status ?? ""));
  for (const row of notes.data ?? []) {
    const id = String(row.order_id);
    related.notes.set(id, [...(related.notes.get(id) ?? []), mapNote(row)]);
  }
  const titles = new Map((agreements.data ?? []).map((row) => [String(row.version), String(row.title)]));
  for (const row of receipts.data ?? []) {
    related.receipts.set(String(row.order_id), {
      version: String(row.agreement_version),
      title: titles.get(String(row.agreement_version)) ?? AGREEMENT_TITLE,
      name: String(row.accepted_by_name),
      email: String(row.accepted_by_email),
      acceptedAt: String(row.accepted_at),
      hash: String(row.agreement_snapshot_hash),
    });
  }
  for (const row of invoices.data ?? []) {
    const status = String(row.status ?? "sent") as CustomInvoiceStatus;
    related.customInvoices.set(String(row.order_id), {
      id: String(row.id),
      invoiceNumber: String(row.invoice_number ?? ""),
      status,
      description: String(row.description ?? ""),
      notes: String(row.notes ?? ""),
      dueDate: row.due_date ? String(row.due_date) : null,
      turnaroundNote: String(row.turnaround_note ?? ""),
      linkedBookingId: row.linked_booking_id ? String(row.linked_booking_id) : null,
      initialDueCents: Number(row.initial_due_cents ?? 0),
      checkoutExpiresAt: row.checkout_expires_at ? String(row.checkout_expires_at) : null,
    });
  }
  return related;
}

export function toOrderView(order: StudioOrderRow, related: Related, token: string | null): OrderView {
  const id = order.order_id;
  const status = related.status.get(id) || "";
  const customInvoice = related.customInvoices.get(id) ?? null;
  const active = order.payment_status === "deposit_paid" || order.payment_status === "paid_in_full";
  const event = active ? orderEvent(order) : null;
  const unlocked = order.payment_status === "paid_in_full" && Boolean(order.final_file_key);
  return {
    id,
    projectTitle: order.project_title,
    packageName: order.package_name,
    category: order.category,
    clientName: order.client_name,
    clientEmail: order.client_email,
    status,
    group: groupFor(order, status, customInvoice),
    paymentOption: order.payment_option,
    paymentStatus: order.payment_status,
    lineItems: order.line_items ?? [],
    subtotalCents: order.subtotal_cents,
    discountCents: order.discount_cents,
    promoCode: order.promo_code,
    totalCents: order.total_cents,
    paidCents: order.amount_paid_cents,
    balanceCents: balanceCents(order),
    receiptUrl: order.receipt_url,
    balanceReceiptUrl: order.balance_receipt_url,
    turnaround: order.turnaround_label,
    revisionsLabel: order.revisions_label,
    revisionsIncluded: order.revisions_included,
    revisionRounds: order.revision_rounds,
    extraRevisionCents: order.extra_revision_cents,
    desiredDate: order.desired_date,
    sessionStart: order.session_start,
    sessionEnd: order.session_end,
    timezone: order.timezone,
    scheduleConflict: order.schedule_conflict,
    meetingNeeded: order.meeting_needed,
    meetingPlatform: order.meeting_platform,
    meetingUrl: active ? order.meeting_url : null,
    meetingNote: order.meeting_note,
    calendar: event ? { event, icsUrl: icsPath(id, token) } : null,
    preview:
      active && order.preview_file_key ? { kind: (order.preview_content_type ?? "").startsWith("video/") ? "video" : "audio" } : null,
    finalReady: active && Boolean(order.final_file_key),
    final: unlocked ? { name: order.final_file_name || "Final files", url: downloadPath(id, token) } : null,
    retentionUntil: order.payment_status === "paid_in_full" ? retentionUntil(order) : null,
    notes: related.notes.get(id) ?? [],
    agreement: related.receipts.get(id) ?? null,
    customInvoice,
    cancelReason: order.cancel_reason,
    createdAt: order.created_at,
  };
}

export async function toAdminView(admin: SupabaseClient, order: StudioOrderRow, related: Related): Promise<AdminOrderView> {
  const links = await orderLinks(admin, order);
  const base = `/api/admin/studio/orders/${order.order_id}/file`;
  return {
    ...toOrderView(order, related, links.token),
    meetingUrl: order.meeting_url,
    preview: order.preview_file_key ? { kind: (order.preview_content_type ?? "").startsWith("video/") ? "video" : "audio" } : null,
    userId: order.user_id,
    previewName: order.preview_file_key ? order.preview_file_name : null,
    finalName: order.final_file_key ? order.final_file_name : null,
    adminPreviewUrl: order.preview_file_key ? `${base}?kind=preview` : null,
    adminFinalUrl: order.final_file_key ? `${base}?kind=final` : null,
    finalEmailSentAt: order.final_email_sent_at,
    balanceLinkSentAt: order.balance_link_sent_at,
    balanceReminderSentAt: order.balance_reminder_sent_at,
    clientUrl: links.order,
  };
}

export async function loadPrefs(admin: SupabaseClient, userId: string): Promise<ClientPrefs> {
  const { data } = await admin.from("studio_client_prefs").select("*").eq("user_id", userId).maybeSingle();
  return {
    contactName: String(data?.contact_name ?? ""),
    phone: String(data?.phone ?? ""),
    preferredPlatform: String(data?.preferred_platform ?? ""),
    emailReminders: data?.email_reminders !== false,
    emailRevisionReplies: data?.email_revision_replies !== false,
  };
}
