import { connection } from "next/server";
import {
  MERCH_ORDER_SELECT,
  mapMerchOrderRow,
  parseFulfillmentStatus,
} from "@/lib/merch";
import { merchFulfillmentSecretMatches } from "@/lib/merch/fulfillment";
import { createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  await connection();
  if (!process.env.MERCH_FULFILLMENT_SECRET?.trim()) {
    return Response.json({ ok: false, error: "Fulfillment callback is not configured." }, { status: 503 });
  }
  if (!merchFulfillmentSecretMatches(request)) {
    return Response.json({ ok: false, error: "Invalid fulfillment secret." }, { status: 401 });
  }
  if (!hasServiceRoleKey()) {
    return Response.json({ ok: false, error: "SUPABASE_SERVICE_ROLE_KEY missing." }, { status: 503 });
  }
  const admin = createServiceRoleClient();
  if (!admin) {
    return Response.json({ ok: false, error: "SUPABASE_SERVICE_ROLE_KEY missing." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as {
    order_id?: unknown;
    external_order_id?: unknown;
    status?: unknown;
    tracking_number?: unknown;
  } | null;

  const orderId = String(body?.order_id ?? "").trim();
  const externalOrderId = String(body?.external_order_id ?? "").trim();
  if (!orderId && !externalOrderId) {
    return Response.json({ ok: false, error: "order_id or external_order_id is required." }, { status: 400 });
  }

  const status = parseFulfillmentStatus(body?.status);
  if (!status) {
    return Response.json(
      { ok: false, error: "status must be pending, sent_to_provider, failed, shipped, or delivered." },
      { status: 400 },
    );
  }

  let query = admin.from("merch_orders").select(MERCH_ORDER_SELECT);
  query = orderId ? query.eq("id", orderId) : query.eq("external_order_id", externalOrderId);
  const { data: existing, error: lookupError } = await query.maybeSingle();
  if (lookupError) return Response.json({ ok: false, error: lookupError.message }, { status: 500 });
  if (!existing) return Response.json({ ok: false, error: "Merch order not found." }, { status: 404 });

  const patch: Record<string, unknown> = {
    fulfillment_status: status,
    updated_at: new Date().toISOString(),
  };
  if (externalOrderId) patch.external_order_id = externalOrderId;
  if (body?.tracking_number !== undefined) {
    patch.tracking_number = String(body.tracking_number ?? "").trim() || null;
  }
  if (status !== "failed") patch.fulfillment_error = null;

  const { data, error } = await admin
    .from("merch_orders")
    .update(patch)
    .eq("id", String((existing as { id: string }).id))
    .select(MERCH_ORDER_SELECT)
    .maybeSingle();
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  if (!data) return Response.json({ ok: false, error: "Merch order not found." }, { status: 404 });
  return Response.json({ ok: true, order: mapMerchOrderRow(data as Record<string, unknown>) });
}
