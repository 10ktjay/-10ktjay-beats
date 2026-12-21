import { writeAuditLog, type AuditActor } from "@/lib/audit-log";
import { PERMISSION_KEYS, serializePermissions, type PermissionsMap } from "@/lib/auth/permissions";
import { isMasterOwnerEmail } from "@/lib/auth/master-owner";
import { sendOwnerAlert } from "@/lib/owner-alerts";
import { buildNewsletterEmail } from "@/lib/newsletter-template";
import { listSubscribers } from "@/lib/newsletter-subscribers";
import { parseAppliesTo } from "@/lib/studio-promo";
import { mergeMasterSale, mergeSettings, type SiteSettings } from "@/lib/site-cms";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import { sendEmail, sendEmailBatch } from "@/lib/resend";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { z } from "zod";

const price = z.number().finite().min(0).max(100000);

export const actionSchemas = {
  "pricing.update": z.object({
    license_basic: price.optional(),
    license_premium: price.optional(),
    license_exclusive: price.optional(),
    mastering_addon: price.optional(),
    multi_beat_discount_pct: z.number().finite().min(0).max(100).optional(),
  }),
  "master_sale.update": z.object({
    enabled: z.boolean().optional(),
    mode: z.enum(["percent", "fixed"]).optional(),
    percent_off: z.number().finite().min(0).max(100).optional(),
    fixed_price: price.optional(),
    label: z.string().trim().max(48).optional(),
    expires_at: z.string().trim().max(40).optional(),
  }),
  "promo.upsert": z.object({
    code: z.string().trim().min(2).max(40),
    label: z.string().trim().max(80).optional(),
    discount_type: z.enum(["percent", "custom"]).default("percent"),
    percent_off: z.number().finite().min(0).max(100).nullable().optional(),
    custom_price: price.nullable().optional(),
    applies_to: z.array(z.string()).optional(),
    expires_at: z.string().trim().max(40).nullable().optional(),
    max_uses: z.number().int().positive().max(100000).nullable().optional(),
    is_active: z.boolean().optional(),
  }),
  "promo.delete": z.object({ id: z.string().uuid() }),
  "order.refund": z.object({
    id: z.string().uuid(),
    reason: z.string().trim().min(2).max(300),
  }),
  "upload.delete": z.object({ id: z.string().uuid() }),
  "team.promote": z.object({ userId: z.string().uuid() }),
  "team.revoke": z.object({ userId: z.string().uuid() }),
  "team.permissions": z.object({
    userId: z.string().uuid(),
    permissions: z.record(z.string(), z.boolean()),
  }),
  "newsletter.send": z.object({
    subject: z.string().trim().min(2).max(140),
    body: z.string().trim().min(2).max(8000),
    mode: z.enum(["test", "all"]),
  }),
} as const;

export type AssistantAction = keyof typeof actionSchemas;

export const WRITE_ACTIONS = Object.keys(actionSchemas) as AssistantAction[];

export function parseAction(action: string, payload: unknown) {
  if (!(action in actionSchemas)) {
    return { ok: false as const, error: "Unknown action." };
  }
  const parsed = actionSchemas[action as AssistantAction].safeParse(payload);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message || "Invalid proposal." };
  }
  return { ok: true as const, action: action as AssistantAction, data: parsed.data };
}

export async function applyAssistantAction(input: {
  action: AssistantAction;
  data: z.infer<(typeof actionSchemas)[AssistantAction]>;
  actor: AuditActor;
  request: Request;
  ownerEmail: string;
}) {
  const admin = createServiceRoleClient();
  if (!admin) return { ok: false as const, error: "Admin client unavailable." };
  const { action, actor, request } = input;

  if (action === "pricing.update" || action === "master_sale.update") {
    const data = input.data as z.infer<(typeof actionSchemas)["pricing.update"]> &
      z.infer<(typeof actionSchemas)["master_sale.update"]>;
    const { data: row } = await admin.from("site_settings").select("settings").eq("id", "main").maybeSingle();
    const current = mergeSettings(row?.settings);
    const next: SiteSettings = { ...current, master_sale: { ...current.master_sale } };
    if (action === "pricing.update") {
      if (data.license_basic != null) next.license_basic = data.license_basic;
      if (data.license_premium != null) next.license_premium = data.license_premium;
      if (data.license_exclusive != null) next.license_exclusive = data.license_exclusive;
      if (data.mastering_addon != null) next.mastering_addon = data.mastering_addon;
      if (data.multi_beat_discount_pct != null) next.multi_beat_discount_pct = data.multi_beat_discount_pct;
    } else {
      next.master_sale = mergeMasterSale({ ...current.master_sale, ...input.data });
    }
    const { error } = await admin
      .from("site_settings")
      .upsert({ id: "main", settings: next, updated_at: new Date().toISOString() });
    if (error) return { ok: false as const, error: error.message };
    await writeAuditLog({
      actor,
      action,
      targetType: "site_settings",
      targetId: "main",
      before: action === "pricing.update" ? {
        license_basic: current.license_basic,
        license_premium: current.license_premium,
        license_exclusive: current.license_exclusive,
      } : current.master_sale,
      after: action === "pricing.update" ? {
        license_basic: next.license_basic,
        license_premium: next.license_premium,
        license_exclusive: next.license_exclusive,
      } : next.master_sale,
      request,
    });
    return { ok: true as const, message: "Settings updated." };
  }

  if (action === "promo.upsert") {
    const data = input.data as z.infer<(typeof actionSchemas)["promo.upsert"]>;
    const code = data.code.trim().toUpperCase().replace(/\s+/g, "");
    const payload = {
      code,
      label: data.label || code,
      discount_type: data.discount_type,
      percent_off: data.discount_type === "percent" ? (data.percent_off ?? null) : null,
      custom_price: data.discount_type === "custom" ? (data.custom_price ?? 0) : null,
      applies_to: parseAppliesTo(data.applies_to),
      expires_at: data.expires_at ? new Date(data.expires_at).toISOString() : null,
      max_uses: data.max_uses ?? null,
      is_active: data.is_active !== false,
      updated_at: new Date().toISOString(),
    };
    const { data: saved, error } = await admin.from("promo_codes").upsert(payload, { onConflict: "code" }).select("id,code").single();
    if (error) return { ok: false as const, error: error.message };
    await writeAuditLog({
      actor,
      action,
      targetType: "promo_codes",
      targetId: saved?.id,
      after: { code, discount_type: payload.discount_type, max_uses: payload.max_uses },
      request,
    });
    return { ok: true as const, message: `Promo ${code} saved.` };
  }

  if (action === "promo.delete") {
    const { id } = input.data as z.infer<(typeof actionSchemas)["promo.delete"]>;
    const { data: before } = await admin.from("promo_codes").select("id,code").eq("id", id).maybeSingle();
    const { error } = await admin.from("promo_codes").delete().eq("id", id);
    if (error) return { ok: false as const, error: error.message };
    await writeAuditLog({ actor, action, targetType: "promo_codes", targetId: id, before, request });
    return { ok: true as const, message: "Promo deleted." };
  }

  if (action === "order.refund") {
    const { id, reason } = input.data as z.infer<(typeof actionSchemas)["order.refund"]>;
    const { data: before } = await admin.from("orders").select("id,order_number,status,total_amount").eq("id", id).maybeSingle();
    if (!before) return { ok: false as const, error: "Order not found." };
    const { error } = await admin.from("orders").update({ status: "refunded" }).eq("id", id);
    if (error) return { ok: false as const, error: error.message };
    await writeAuditLog({
      actor,
      action,
      targetType: "orders",
      targetId: id,
      before,
      after: { status: "refunded", reason },
      request,
    });
    return {
      ok: true as const,
      message: `Order ${before.order_number || id} marked refunded in the studio. Card refunds still happen in Stripe.`,
    };
  }

  if (action === "upload.delete") {
    const { id } = input.data as z.infer<(typeof actionSchemas)["upload.delete"]>;
    const { data: before } = await admin
      .from("uploads")
      .select("id,title,kind,status,is_hidden,deleted_at")
      .eq("id", id)
      .maybeSingle();
    if (!before) return { ok: false as const, error: "Upload not found." };
    const { softDeleteUploadPatch } = await import("@/lib/visibility");
    const { error } = await admin
      .from("uploads")
      .update(softDeleteUploadPatch())
      .eq("id", id);
    if (error) return { ok: false as const, error: error.message };
    await writeAuditLog({
      actor,
      action: "item_deleted",
      targetType: "uploads",
      targetId: id,
      before,
      request,
    });
    return { ok: true as const, message: `Soft-deleted ${before.title} (removed from public surfaces).` };
  }

  if (action === "team.promote" || action === "team.revoke" || action === "team.permissions") {
    const userId = (input.data as { userId: string }).userId;
    if (userId === actor.id) return { ok: false as const, error: "You cannot change your own role here." };
    const { data: target } = await admin.from("profiles").select("id,email,role,permissions").eq("id", userId).maybeSingle();
    if (!target) return { ok: false as const, error: "Profile not found." };
    if (target.role === "owner" || isMasterOwnerEmail(target.email)) {
      return { ok: false as const, error: "Cannot modify the owner account." };
    }
    let patch: Record<string, unknown>;
    if (action === "team.promote") patch = { role: "admin", updated_at: new Date().toISOString() };
    else if (action === "team.revoke") {
      patch = { role: "user", permissions: serializePermissions({}), updated_at: new Date().toISOString() };
    } else {
      const incoming = (input.data as z.infer<(typeof actionSchemas)["team.permissions"]>).permissions;
      const next: PermissionsMap = {};
      for (const key of PERMISSION_KEYS) {
        if (incoming[key] === true) next[key] = true;
      }
      const serialized = serializePermissions(next);
      const hasAny = PERMISSION_KEYS.some((key) => serialized[key]);
      patch = { role: hasAny ? "admin" : "user", permissions: serialized, updated_at: new Date().toISOString() };
    }
    const { error } = await admin.from("profiles").update(patch).eq("id", userId);
    if (error) return { ok: false as const, error: error.message };
    await writeAuditLog({
      actor,
      action,
      targetType: "profiles",
      targetId: userId,
      before: { role: target.role },
      after: { role: patch.role },
      request,
    });
    await sendOwnerAlert({
      kind: "role_change",
      subject: "Team role changed",
      text: `${actor.email || "owner"} ran ${action} on ${target.email || userId}. New role: ${String(patch.role)}.`,
    });
    return { ok: true as const, message: "Team update saved." };
  }

  const mail = input.data as z.infer<(typeof actionSchemas)["newsletter.send"]>;
  const siteUrl = getConfiguredSiteUrl();
  if (mail.mode === "test") {
    const result = await sendEmail({
      to: input.ownerEmail,
      subject: `[TEST] ${mail.subject}`,
      text: mail.body,
    });
    if (!result.ok) return { ok: false as const, error: result.error };
    await writeAuditLog({
      actor,
      action,
      targetType: "newsletter",
      targetId: "test",
      after: { subject: mail.subject, mode: "test" },
      request,
    });
    return { ok: true as const, message: result.stubbed ? "Test email stubbed." : "Test email sent." };
  }
  const listed = await listSubscribers({ includeUnsubscribed: false });
  if (!listed.ok) return { ok: false as const, error: listed.error };
  if (!listed.rows.length) return { ok: false as const, error: "No active subscribers." };
  const items = listed.rows.map((row) => {
    const unsubscribeUrl = `${siteUrl}/api/newsletter/unsubscribe?token=${encodeURIComponent(row.unsubscribe_token)}`;
    const rendered = buildNewsletterEmail({
      subject: mail.subject,
      previewText: "",
      body: mail.body,
      unsubscribeUrl,
      siteUrl,
    });
    return {
      to: row.email,
      subject: mail.subject,
      text: rendered.text,
      html: rendered.html,
      headers: { "List-Unsubscribe": `<${unsubscribeUrl}>` },
    };
  });
  const sent = await sendEmailBatch(items);
  await writeAuditLog({
    actor,
    action,
    targetType: "newsletter",
    targetId: "all",
    after: { subject: mail.subject, sent: sent.sent, failed: sent.failed },
    request,
  });
  return { ok: true as const, message: `Sent ${sent.sent}, failed ${sent.failed}.` };
}
