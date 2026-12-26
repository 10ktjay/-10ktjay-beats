import {
  MERCH_ORDER_SELECT,
  mapMerchOrderRow,
  parseFulfillmentType,
  safeMerchWebhookUrl,
  type MerchFulfillmentType,
  type MerchItem,
  type MerchOrder,
} from "@/lib/merch";
import { sendOwnerCopy } from "@/lib/owner-notify";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export const MERCH_FULFILLMENT_SECRET_HEADER = "x-merch-fulfillment-secret";

type FulfillmentItem = Pick<
  MerchItem,
  "title" | "fulfillment_type" | "fulfillment_provider" | "external_sku" | "fulfillment_webhook_url"
>;

function webhookUrlFor(item: FulfillmentItem) {
  return (
    safeMerchWebhookUrl(item.fulfillment_webhook_url) ||
    safeMerchWebhookUrl(process.env.MERCH_FULFILLMENT_WEBHOOK_URL)
  );
}

function fulfillmentSecret() {
  return process.env.MERCH_FULFILLMENT_SECRET?.trim() || "";
}

async function updateOrder(
  orderId: string,
  patch: Record<string, unknown>,
): Promise<MerchOrder | null> {
  const admin = createServiceRoleClient();
  if (!admin) return null;
  const { data, error } = await admin
    .from("merch_orders")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", orderId)
    .select(MERCH_ORDER_SELECT)
    .maybeSingle();
  if (error || !data) {
    console.error("[merch:fulfillment] update", error?.message || "missing order");
    return null;
  }
  return mapMerchOrderRow(data as Record<string, unknown>);
}

function extractExternalOrderId(payload: unknown) {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const raw = record.external_order_id ?? record.order_id ?? record.id;
  const value = String(raw ?? "").trim();
  return value || null;
}

async function notifyOwnerPending(order: MerchOrder, item: FulfillmentItem) {
  const text = [
    "A merch order is waiting for manual fulfillment.",
    `Order: ${order.id}`,
    `Item: ${order.item_title}`,
    `Mode: ${order.fulfillment_type}`,
    `Provider: ${item.fulfillment_provider || order.fulfillment_provider || "—"}`,
    `SKU: ${item.external_sku || order.external_sku || "—"}`,
    `Option: ${order.selected_option || "—"}`,
    `Qty: ${order.quantity}`,
    `Customer: ${order.customer_name || "—"} <${order.customer_email || "—"}>`,
    `Ship to: ${order.shipping_address ? JSON.stringify(order.shipping_address) : "—"}`,
    "No fulfillment webhook URL or provider key is configured.",
  ].join("\n");
  await sendOwnerCopy({
    subject: `Merch fulfillment pending · ${order.item_title}`,
    text,
    replyTo: order.customer_email || undefined,
  }).catch((err) => console.error("[merch:fulfillment:notify]", err instanceof Error ? err.message : err));
}

/**
 * Send a paid merch order to a POD / 3PL webhook.
 * self_ship is a no-op. Missing webhook/key leaves the order pending and emails the owner.
 */
export async function sendOrderToThirdParty(order: MerchOrder, item: FulfillmentItem) {
  const mode: MerchFulfillmentType =
    parseFulfillmentType(item.fulfillment_type) ?? order.fulfillment_type ?? "self_ship";
  if (mode === "self_ship") return order;

  const webhook = webhookUrlFor(item);
  const secret = fulfillmentSecret();
  if (!webhook) {
    const pending = await updateOrder(order.id, {
      fulfillment_status: "pending",
      fulfillment_error: null,
    });
    await notifyOwnerPending(pending ?? order, item);
    return pending ?? order;
  }

  const payload = {
    order_id: order.id,
    external_sku: item.external_sku || order.external_sku,
    item_title: order.item_title || item.title,
    selected_option: order.selected_option,
    quantity: order.quantity,
    customer_name: order.customer_name,
    customer_email: order.customer_email,
    shipping_address: order.shipping_address,
    provider: item.fulfillment_provider || order.fulfillment_provider,
  };

  try {
    const response = await fetch(webhook, {
      method: "POST",
      redirect: "manual",
      headers: {
        "content-type": "application/json",
        ...(secret ? { [MERCH_FULFILLMENT_SECRET_HEADER]: secret } : {}),
      },
      body: JSON.stringify(payload),
    });
    const body = (await response.json().catch(() => null)) as unknown;
    if (response.status < 200 || response.status >= 300) {
      const detail =
        body && typeof body === "object" && "error" in body
          ? String((body as { error?: unknown }).error ?? "")
          : "";
      return (
        (await updateOrder(order.id, {
          fulfillment_status: "failed",
          fulfillment_error: `Provider returned HTTP ${response.status}${detail ? `: ${detail}` : ""}`.slice(
            0,
            500,
          ),
        })) ?? order
      );
    }
    return (
      (await updateOrder(order.id, {
        fulfillment_status: "sent_to_provider",
        fulfillment_error: null,
        external_order_id: extractExternalOrderId(body) || order.external_order_id,
      })) ?? order
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Provider request failed.";
    return (
      (await updateOrder(order.id, {
        fulfillment_status: "failed",
        fulfillment_error: message.slice(0, 500),
      })) ?? order
    );
  }
}

export function merchFulfillmentSecretMatches(request: Request) {
  const expected = fulfillmentSecret();
  if (!expected) return false;
  const header =
    request.headers.get(MERCH_FULFILLMENT_SECRET_HEADER)?.trim() ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    "";
  return header.length > 0 && header === expected;
}
