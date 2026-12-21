import { writeAuditLog } from "@/lib/audit-log";
import { requireAdminSession, requireAnyPermission } from "@/lib/auth/require-admin";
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

function parseCents(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
}

function dollarsToCents(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export async function GET() {
  const auth = await requireAnyPermission(["pricing_view", "pricing_edit"]);
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = createServiceRoleClient() ?? createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { data, error } = await admin
    .from("custom_beat_prices")
    .select(
      "id,buyer_email,buyer_user_id,beat_id,license_tier,custom_price_cents,expires_at,created_by,created_at",
    )
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({
    ok: true,
    prices: (data ?? []).map((row) => serializeCustomBeatPrice(row as CustomBeatPriceRow)),
  });
}

export async function POST(request: Request) {
  const auth = await requireAdminSession("pricing_edit");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = createServiceRoleClient() ?? createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const buyerEmailRaw = typeof body?.buyer_email === "string" ? body.buyer_email.trim() : "";
  const buyerEmail = buyerEmailRaw ? buyerEmailRaw.toLowerCase() : null;
  const buyerUserId =
    typeof body?.buyer_user_id === "string" && body.buyer_user_id.trim()
      ? body.buyer_user_id.trim()
      : null;

  if (!buyerEmail && !buyerUserId) {
    return Response.json(
      { ok: false, error: "Buyer required — enter buyer email and/or buyer user id." },
      { status: 400 },
    );
  }

  const beatId =
    typeof body?.beat_id === "string" && body.beat_id.trim() ? body.beat_id.trim() : null;
  const tierRaw =
    typeof body?.license_tier === "string" ? body.license_tier.trim().toLowerCase() : "";
  const licenseTier = tierRaw && TIERS.has(tierRaw as LicenseId) ? (tierRaw as LicenseId) : null;
  if (tierRaw && !licenseTier) {
    return Response.json(
      { ok: false, error: "license_tier must be basic, premium, exclusive, or blank." },
      { status: 400 },
    );
  }

  const cents =
    body && "custom_price_cents" in body
      ? parseCents(body.custom_price_cents)
      : dollarsToCents(body?.custom_price ?? body?.price);
  if (cents == null || cents < 0) {
    return Response.json(
      { ok: false, error: "custom_price_cents / custom_price required." },
      { status: 400 },
    );
  }

  const payload = {
    buyer_email: buyerEmail,
    buyer_user_id: buyerUserId,
    beat_id: beatId,
    license_tier: licenseTier,
    custom_price_cents: cents,
    expires_at: parseExpiresAt(body?.expires_at),
    created_by: auth.profile.id,
  };

  const { data, error } = await admin
    .from("custom_beat_prices")
    .insert(payload)
    .select(
      "id,buyer_email,buyer_user_id,beat_id,license_tier,custom_price_cents,expires_at,created_by,created_at",
    )
    .single();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  await writeAuditLog({
    actor: auth.profile,
    action: "custom_beat_price.create",
    targetType: "custom_beat_prices",
    targetId: (data as { id?: string })?.id,
    after: payload,
    request,
  });

  return Response.json({
    ok: true,
    price: serializeCustomBeatPrice(data as CustomBeatPriceRow),
  });
}
