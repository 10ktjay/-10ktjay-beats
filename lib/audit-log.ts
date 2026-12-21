import { createServiceRoleClient } from "@/lib/supabase/admin";
import { clientIp } from "@/lib/rate-limit";

export type AuditActor = {
  id?: string | null;
  email?: string | null;
  role?: string | null;
};

export type AuditEntry = {
  actor?: AuditActor | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  before?: unknown;
  after?: unknown;
  request?: Request | null;
};

export async function writeAuditLog(entry: AuditEntry) {
  const admin = createServiceRoleClient();
  if (!admin) return;
  const ip = entry.request ? clientIp(entry.request) : null;
  const userAgent = entry.request?.headers.get("user-agent")?.slice(0, 300) ?? null;
  const { error } = await admin.from("audit_logs").insert({
    actor_id: entry.actor?.id ?? null,
    actor_email: entry.actor?.email ?? null,
    actor_role: entry.actor?.role ?? null,
    action: entry.action.slice(0, 120),
    target_type: entry.targetType ?? null,
    target_id: entry.targetId ? String(entry.targetId).slice(0, 200) : null,
    before_state: entry.before ?? null,
    after_state: entry.after ?? null,
    ip_address: ip,
    user_agent: userAgent,
  });
  if (error) console.error("[audit]", error.message);
}
