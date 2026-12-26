import type Stripe from "stripe";
import {
  MERCH_ADMIN_SELECT,
  MERCH_ORDER_SELECT,
  mapMerchOrderRow,
  mapMerchRow,
  type MerchOrder,
} from "@/lib/merch";
import { sendOrderToThirdParty } from "@/lib/merch/fulfillment";
import { createServiceRoleClient } from "@/lib/supabase/admin";

function shippingFromSession(session: Stripe.Checkout.Session) {
  const details = session.collected_information?.shipping_details;
  if (!details) return null;
  return {
    name: details.name ?? null,
    address: details.address ?? null,
  };
}

export async function recordPaidMerchOrder(session: Stripe.Checkout.Session) {
  const admin = createServiceRoleClient();
  if (!admin) {
    console.info("[stripe:merch] service role missing — skipped merch order");
    return;
  }

  const itemId = session.metadata?.merchItemId?.trim() || "";
  if (!itemId) {
    console.error("[stripe:merch] missing merchItemId", session.id);
    return;
  }

  const { data: existing } = await admin
    .from("merch_orders")
    .select(MERCH_ORDER_SELECT)
    .eq("stripe_session_id", session.id)
    .maybeSingle();
  if (existing) return;

  const { data: itemRow, error: itemError } = await admin
    .from("merch_items")
    .select(MERCH_ADMIN_SELECT)
    .eq("id", itemId)
    .maybeSingle();
  if (itemError || !itemRow) {
    console.error("[stripe:merch] item missing", itemError?.message || itemId);
    return;
  }
  const item = mapMerchRow(itemRow as Record<string, unknown>);
  const quantity = Math.max(1, Number.parseInt(session.metadata?.quantity || "1", 10) || 1);
  const selected = session.metadata?.selectedOption?.trim() || null;
  const customerName =
    session.metadata?.legalName ||
    session.collected_information?.shipping_details?.name ||
    session.customer_details?.name ||
    null;
  const customerEmail =
    session.metadata?.email || session.customer_email || session.customer_details?.email || null;

  const { data: inserted, error } = await admin
    .from("merch_orders")
    .insert({
      merch_item_id: item.id,
      stripe_session_id: session.id,
      item_title: item.title,
      selected_option: selected,
      quantity,
      amount_cents: session.amount_total ?? 0,
      customer_name: customerName,
      customer_email: customerEmail,
      shipping_address: shippingFromSession(session),
      fulfillment_type: item.fulfillment_type,
      fulfillment_provider: item.fulfillment_provider,
      external_sku: item.external_sku,
      fulfillment_status: "pending",
      updated_at: new Date().toISOString(),
    })
    .select(MERCH_ORDER_SELECT)
    .single();

  if (error) {
    if (/duplicate|unique/i.test(error.message)) return;
    throw error;
  }

  const order = mapMerchOrderRow(inserted as Record<string, unknown>);
  await sendOrderToThirdParty(order, item);
}

export async function retryMerchOrderFulfillment(orderId: string): Promise<MerchOrder> {
  const admin = createServiceRoleClient();
  if (!admin) throw new Error("SUPABASE_SERVICE_ROLE_KEY missing — cannot retry merch fulfillment.");

  const { data: orderRow, error } = await admin
    .from("merch_orders")
    .select(MERCH_ORDER_SELECT)
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!orderRow) throw new Error("Merch order not found.");
  const order = mapMerchOrderRow(orderRow as Record<string, unknown>);
  if (order.fulfillment_type === "self_ship") {
    throw new Error("Self-Ship orders are not sent to a provider.");
  }
  if (order.fulfillment_status !== "pending" && order.fulfillment_status !== "failed") {
    throw new Error("Only pending or failed third-party orders can be sent again.");
  }
  if (!order.merch_item_id) throw new Error("This order is missing its merch item.");

  const { data: itemRow, error: itemError } = await admin
    .from("merch_items")
    .select(MERCH_ADMIN_SELECT)
    .eq("id", order.merch_item_id)
    .maybeSingle();
  if (itemError) throw new Error(itemError.message);
  if (!itemRow) throw new Error("Merch item not found.");
  return sendOrderToThirdParty(order, mapMerchRow(itemRow as Record<string, unknown>));
}
