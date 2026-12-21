import { writeAuditLog } from "@/lib/audit-log";
import { requireAdminSession } from "@/lib/auth/require-admin";
import { serializeCustomBeatPrice, type CustomBeatPriceRow } from "@/lib/custom-beat-prices";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import type { LicenseId } from "@/lib/types";

const TIERS = new Set<LicenseId>(["basic", "premium", "exclusive"]);

function parseExpiresAt(value: unknown): string | null {
  if (value == null || value === "") return null;
  const raw = String(value).trim();
  if (!raw) return null;
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return null;
  return new Date(ts).toISOString();
}

function dollarsToCents(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  const auth = await requireAdminSession("pricing_edit");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  if (!id) return Response.json({ ok: false, error: "Missing id." }, { status: 400 });

  const admin = createServiceRoleClient() ?? createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { data: before, error: beforeErr } = await admin
    .from("custom_beat_prices")
    .select(
      "id,buyer_email,buyer_user_id,beat_id,license_tier,custom_price_cents,expires_at,created_by,created_at",
    )
    .eq("id", id)
    .maybeSingle();
  if (beforeErr) return Response.json({ ok: false, error: beforeErr.message }, { status: 500 });
  if (!before) return Response.json({ ok: false, error: "Override not found." }, { status: 404 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const patch: Record<string, unknown> = {};

  if ("buyer_email" in (body ?? {})) {
    const raw = typeof body?.buyer_email === "string" ? body.buyer_email.trim().toLowerCase() : "";
    patch.buyer_email = raw || null;
  }
  if ("buyer_user_id" in (body ?? {})) {
    const raw = typeof body?.buyer_user_id === "string" ? body.buyer_user_id.trim() : "";
    patch.buyer_user_id = raw || null;
  }
  if ("beat_id" in (body ?? {})) {
    const raw = typeof body?.beat_id === "string" ? body.beat_id.trim() : "";
    patch.beat_id = raw || null;
  }
  if ("license_tier" in (body ?? {})) {
    const raw = typeof body?.license_tier === "string" ? body.license_tier.trim().toLowerCase() : "";
    if (raw && !TIERS.has(raw as LicenseId)) {
      return Response.json({ ok: false, error: "Invalid license_tier." }, { status: 400 });
    }
    patch.license_tier = raw || null;
  }
  if ("custom_price_cents" in (body ?? {})) {
    const n = Number(body?.custom_price_cents);
    if (!Number.isFinite(n) || n < 0) {
      return Response.json({ ok: false, error: "Invalid custom_price_cents." }, { status: 400 });
    }
    patch.custom_price_cents = Math.round(n);
  } else if ("custom_price" in (body ?? {}) || "price" in (body ?? {})) {
    const cents = dollarsToCents(body?.custom_price ?? body?.price);
    if (cents == null) {
      return Response.json({ ok: false, error: "Invalid custom_price." }, { status: 400 });
    }
    patch.custom_price_cents = cents;
  }
  if ("expires_at" in (body ?? {})) {
    patch.expires_at = parseExpiresAt(body?.expires_at);
  }

  const nextEmail =
    "buyer_email" in patch ? (patch.buyer_email as string | null) : before.buyer_email;
  const nextUser =
    "buyer_user_id" in patch ? (patch.buyer_user_id as string | null) : before.buyer_user_id;
  if (!nextEmail && !nextUser) {
    return Response.json(
      { ok: false, error: "Buyer required — enter buyer email and/or buyer user id." },
      { status: 400 },
    );
  }

  const { data, error } = await admin
    .from("custom_beat_prices")
    .update(patch)
    .eq("id", id)
    .select(
      "id,buyer_email,buyer_user_id,beat_id,license_tier,custom_price_cents,expires_at,created_by,created_at",
    )
    .single();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  await writeAuditLog({
    actor: auth.profile,
    action: "custom_beat_price.update",
    targetType: "custom_beat_prices",
    targetId: id,
    before,
    after: data,
    request,
  });

  return Response.json({
    ok: true,
    price: serializeCustomBeatPrice(data as CustomBeatPriceRow),
  });
}

export async function DELETE(request: Request, context: Ctx) {
  const auth = await requireAdminSession("pricing_edit");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  if (!id) return Response.json({ ok: false, error: "Missing id." }, { status: 400 });

  const admin = createServiceRoleClient() ?? createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { data: before, error: beforeErr } = await admin
    .from("custom_beat_prices")
    .select(
      "id,buyer_email,buyer_user_id,beat_id,license_tier,custom_price_cents,expires_at,created_by,created_at",
    )
    .eq("id", id)
    .maybeSingle();
  if (beforeErr) return Response.json({ ok: false, error: beforeErr.message }, { status: 500 });
  if (!before) return Response.json({ ok: false, error: "Override not found." }, { status: 404 });

  const { error } = await admin.from("custom_beat_prices").delete().eq("id", id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  await writeAuditLog({
    actor: auth.profile,
    action: "custom_beat_price.revoke",
    targetType: "custom_beat_prices",
    targetId: id,
    before,
    request,
  });

  return Response.json({ ok: true, revoked: true, id });
}
