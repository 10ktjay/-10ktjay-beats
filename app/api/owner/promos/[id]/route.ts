import { requireAdminSession } from "@/lib/auth/require-admin";
import { parseAppliesTo, mapStudioPromoRow } from "@/lib/studio-promo";
import { createAdminClient } from "@/lib/supabase/admin";

type Ctx = { params: Promise<{ id: string }> };

function parseOptionalNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function parseMaxUses(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const floored = Math.floor(n);
  return floored <= 0 ? null : floored;
}

function parseExpiresAt(value: unknown): string | null {
  if (value == null || value === "") return null;
  const raw = String(value).trim();
  if (!raw) return null;
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return null;
  return new Date(ts).toISOString();
}

function serializePromo(row: Record<string, unknown>) {
  const mapped = mapStudioPromoRow(row);
  return {
    id: mapped.id,
    code: mapped.code,
    label: mapped.label,
    percent_off: mapped.percent_off,
    amount_off: mapped.amount_off,
    discount_type: mapped.discount_type,
    custom_price: mapped.custom_price,
    applies_to: mapped.applies_to,
    expires_at: mapped.expires_at,
    max_uses: mapped.max_uses,
    uses_count: mapped.uses_count,
    is_active: mapped.is_active,
  };
}

export async function PATCH(request: Request, context: Ctx) {
  const auth = await requireAdminSession("promos_orders");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ ok: false, error: "Invalid JSON." }, { status: 400 });

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.label === "string") patch.label = body.label;
  if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
  if (typeof body.code === "string") {
    const code = body.code.trim().toUpperCase().replace(/\s+/g, "");
    if (code.length >= 2) patch.code = code;
  }

  const mode = body.discount_type ?? body.mode;
  if (mode === "custom" || mode === "percent") {
    patch.discount_type = mode;
  }

  if ("percent_off" in body) {
    patch.percent_off = parseOptionalNumber(body.percent_off);
  }
  if ("amount_off" in body) {
    patch.amount_off = parseOptionalNumber(body.amount_off);
  }
  if ("custom_price" in body) {
    const customPrice = parseOptionalNumber(body.custom_price);
    if (customPrice != null && customPrice < 0) {
      return Response.json({ ok: false, error: "Custom price cannot be negative." }, { status: 400 });
    }
    patch.custom_price = customPrice ?? 0;
  }
  if ("applies_to" in body) {
    patch.applies_to = parseAppliesTo(body.applies_to);
  }
  if ("expires_at" in body) {
    patch.expires_at = parseExpiresAt(body.expires_at);
  }
  if ("max_uses" in body) {
    patch.max_uses = parseMaxUses(body.max_uses);
  }

  if (patch.discount_type === "custom") {
    if (!("custom_price" in patch)) patch.custom_price = 0;
    patch.percent_off = null;
  }
  if (patch.discount_type === "percent") {
    patch.custom_price = null;
  }

  const { data, error } = await admin.from("promo_codes").update(patch).eq("id", id).select("*").single();
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, promo: serializePromo(data as Record<string, unknown>) });
}

export async function DELETE(_request: Request, context: Ctx) {
  const auth = await requireAdminSession("promos_orders");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const { id } = await context.params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { error } = await admin.from("promo_codes").delete().eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
