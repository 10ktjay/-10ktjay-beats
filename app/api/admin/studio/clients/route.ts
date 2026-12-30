import { balanceCents } from "@/lib/studio/orders";
import { withAdmin } from "@/lib/studio/route";
import { ok } from "@/lib/studio/server-config";
import type { AdminClient, StudioOrderRow } from "@/lib/studio/types";

export async function GET() {
  return withAdmin(["promos_orders", "moderation_users"], async ({ admin }) => {
    const [profiles, orders, prefs] = await Promise.all([
      admin.from("profiles").select("id,email,display_name,first_name,last_name,created_at").order("created_at", { ascending: false }).limit(500),
      admin.from("studio_orders").select("*").order("created_at", { ascending: false }).limit(1000),
      admin.from("studio_client_prefs").select("*").limit(1000),
    ]);
    if (profiles.error || orders.error) throw new Error((profiles.error ?? orders.error)!.message);
    const prefMap = new Map((prefs.data ?? []).map((p) => [String(p.user_id), p]));
    const clients = new Map<string, AdminClient>();
    const blank = (key: string, name: string, email: string): AdminClient => ({
      key, name, email, hasAccount: false, phone: "", platform: "", orders: 0, paidCents: 0, balanceCents: 0, lastOrderAt: null, joinedAt: null, bookings: [],
    });
    for (const p of profiles.data ?? []) {
      const pref = prefMap.get(String(p.id));
      const name = pref?.contact_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || p.display_name || "";
      clients.set(String(p.id), { ...blank(String(p.id), String(name), String(p.email ?? "")), hasAccount: true, phone: pref?.phone ?? "", platform: pref?.preferred_platform ?? "", joinedAt: p.created_at ?? null });
    }
    for (const o of (orders.data ?? []) as StudioOrderRow[]) {
      if (o.payment_status === "pending") continue;
      const key = o.user_id ?? `guest:${o.client_email}`;
      const c = clients.get(key) ?? { ...blank(key, o.client_name, o.client_email), hasAccount: Boolean(o.user_id) };
      clients.set(key, c);
      c.name ||= o.client_name;
      c.email ||= o.client_email;
      c.orders += 1;
      c.paidCents += o.amount_paid_cents;
      c.balanceCents += balanceCents(o);
      c.lastOrderAt ??= o.created_at;
      if (c.bookings.length < 10) c.bookings.push({ id: o.order_id, title: o.project_title, status: o.payment_status });
    }
    const list = [...clients.values()].sort((a, b) => (b.lastOrderAt ?? "").localeCompare(a.lastOrderAt ?? ""));
    return ok({ clients: list });
  });
}
