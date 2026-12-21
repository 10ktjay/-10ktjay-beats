import { loadBuyerCustomBeatPrices, serializeCustomBeatPrice } from "@/lib/custom-beat-prices";
import { createClientOrNull } from "@/utils/supabase/server";

/** Signed-in buyer: active custom beat price overrides for storefront display. */
export async function GET() {
  const supabase = await createClientOrNull();
  if (!supabase) {
    return Response.json({ ok: true, prices: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return Response.json({ ok: true, prices: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  const rows = await loadBuyerCustomBeatPrices({
    buyerUserId: user.id,
    buyerEmail: user.email ?? null,
  });
  const now = Date.now();
  const active = rows.filter((row) => {
    if (!row.expires_at) return true;
    const ts = Date.parse(row.expires_at);
    return !Number.isFinite(ts) || ts > now;
  });

  return Response.json(
    { ok: true, prices: active.map(serializeCustomBeatPrice) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
