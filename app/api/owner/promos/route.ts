import { writeAuditLog } from "@/lib/audit-log";
import { requireAdminSession } from "@/lib/auth/require-admin";
import { parseAppliesTo, mapStudioPromoRow } from "@/lib/studio-promo";
import { createAdminClient } from "@/lib/supabase/admin";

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

export async function POST(request: Request) {
  const auth = await requireAdminSession("promos_orders");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const code = String(body?.code ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  if (code.length < 2) return Response.json({ ok: false, error: "Promo code required." }, { status: 400 });

  const discountType = body?.discount_type === "custom" || body?.mode === "custom" ? "custom" : "percent";
  const percentOff = parseOptionalNumber(body?.percent_off);
  const customPrice = parseOptionalNumber(body?.custom_price);
  if (discountType === "custom" && customPrice != null && customPrice < 0) {
    return Response.json({ ok: false, error: "Custom price cannot be negative." }, { status: 400 });
  }
  if (discountType === "percent" && percentOff != null && (percentOff < 0 || percentOff > 100)) {
    return Response.json({ ok: false, error: "Percent off must be between 0 and 100." }, { status: 400 });
  }

  const payload = {
    code,
    label: String(body?.label ?? code),
    percent_off: discountType === "percent" ? percentOff : null,
    amount_off: parseOptionalNumber(body?.amount_off),
    discount_type: discountType,
    custom_price: discountType === "custom" ? (customPrice ?? 0) : null,
    applies_to: parseAppliesTo(body?.applies_to),
    expires_at: parseExpiresAt(body?.expires_at),
    max_uses: parseMaxUses(body?.max_uses),
    is_active: body?.is_active !== false,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await admin
    .from("promo_codes")
    .upsert(payload, { onConflict: "code" })
    .select("*")
    .single();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  await writeAuditLog({
    actor: auth.profile,
    action: "promo.upsert",
    targetType: "promo_codes",
    targetId: (data as { id?: string })?.id,
    after: { code },
    request,
  });
  return Response.json({ ok: true, promo: serializePromo(data as Record<string, unknown>) });
}
