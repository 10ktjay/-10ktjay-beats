import { BRAND_NAME } from "@/lib/brand";
import {
  buildBrandedEmail,
  escapeEmailHtml,
} from "@/lib/email-template";
import { formatOwnerBlock } from "@/lib/owner-notify";

export type PurchaseOrderEmailItem = {
  label: string;
  price?: number;
};

/**
 * Buyer order confirmation: order summary + Download Your Files → /account.
 * Never attaches files or embeds R2 signed URLs — downloads stay account-gated.
 */
export function buildPurchaseOrderEmail(input: {
  orderNumber: string;
  paidLabel: string;
  items: PurchaseOrderEmailItem[];
  siteUrl: string;
  receiptUrl?: string | null;
  licensingUrl?: string;
  refundUrl?: string;
}) {
  const accountUrl = `${input.siteUrl}/account`;
  const licensingUrl = input.licensingUrl ?? `${input.siteUrl}/licensing`;
  const refundUrl = input.refundUrl ?? `${input.siteUrl}/refund-policy`;
  const subject = `${BRAND_NAME} order confirmed · ${input.orderNumber}`;

  const itemLines =
    input.items.length > 0
      ? input.items.map((item, index) => {
          const price =
            typeof item.price === "number" && Number.isFinite(item.price)
              ? ` · $${item.price.toFixed(2)}`
              : "";
          return `  ${index + 1}. ${item.label}${price}`;
        })
      : ["  (see Stripe receipt)"];

  const text = formatOwnerBlock([
    `Thanks for your order from ${BRAND_NAME}.`,
    "",
    "Order summary",
    `Order: ${input.orderNumber}`,
    `Total paid: ${input.paidLabel}`,
    input.receiptUrl ? `Stripe receipt: ${input.receiptUrl}` : null,
    "",
    "Items:",
    ...itemLines,
    "",
    `Download Your Files: ${accountUrl}`,
    "Your files stay in your Account — re-download anytime. We do not attach oversized lease files to email (keeps delivery light and downloads protected).",
    "",
    `License terms: ${licensingUrl}`,
    `Refunds: ${refundUrl}`,
    "",
    "If a file is corrupt or the wrong beat, reply within 24 hours with your order number.",
    "",
    `— ${BRAND_NAME}`,
  ]);

  const rowsHtml = input.items.length
    ? input.items
        .map((item) => {
          const price =
            typeof item.price === "number" && Number.isFinite(item.price)
              ? `$${item.price.toFixed(2)}`
              : "";
          return `<tr>
              <td style="padding:8px 0;border-bottom:1px solid #2A2A2A;color:#E5E7EB;font-size:14px;line-height:1.5;">${escapeEmailHtml(item.label)}</td>
              <td style="padding:8px 0;border-bottom:1px solid #2A2A2A;color:#9CA3AF;font-size:14px;line-height:1.5;text-align:right;white-space:nowrap;">${escapeEmailHtml(price)}</td>
            </tr>`;
        })
        .join("")
    : `<tr><td colspan="2" style="padding:8px 0;color:#9CA3AF;font-size:14px;">See your Stripe receipt for line items.</td></tr>`;

  const bodyHtml = `
              <p style="margin:0 0 1rem;line-height:1.6;color:#E5E7EB;">Thanks for your order from ${escapeEmailHtml(BRAND_NAME)}.</p>
              <p style="margin:0 0 0.35rem;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#E11D2E;">Order summary</p>
              <p style="margin:0 0 0.25rem;line-height:1.6;color:#E5E7EB;"><strong style="color:#FFFFFF;">Order:</strong> ${escapeEmailHtml(input.orderNumber)}</p>
              <p style="margin:0 0 1rem;line-height:1.6;color:#E5E7EB;"><strong style="color:#FFFFFF;">Total paid:</strong> ${escapeEmailHtml(input.paidLabel)}</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 1.25rem;border-collapse:collapse;">
                ${rowsHtml}
              </table>
              ${
                input.receiptUrl
                  ? `<p style="margin:0 0 1.25rem;font-size:13px;line-height:1.5;color:#9CA3AF;"><a href="${escapeEmailHtml(input.receiptUrl)}" style="color:#E11D2E;text-decoration:underline;">View Stripe receipt</a></p>`
                  : ""
              }
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 1rem;">
                <tr>
                  <td style="border-radius:4px;background:#E11D2E;">
                    <a href="${escapeEmailHtml(accountUrl)}" style="display:inline-block;padding:12px 20px;background:#E11D2E;color:#FFFFFF;font-size:14px;font-weight:700;text-decoration:none;border-radius:4px;">Download Your Files</a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 1rem;font-size:13px;line-height:1.55;color:#9CA3AF;">Your files stay in your Account — open Account anytime to re-download. We do not attach oversized lease files to email, so downloads stay protected through your account.</p>
              <p style="margin:0;font-size:13px;line-height:1.55;color:#9CA3AF;">
                <a href="${escapeEmailHtml(licensingUrl)}" style="color:#E11D2E;text-decoration:underline;">License terms</a>
                ·
                <a href="${escapeEmailHtml(refundUrl)}" style="color:#E11D2E;text-decoration:underline;">Refunds</a>
              </p>
              <p style="margin:1rem 0 0;font-size:13px;line-height:1.55;color:#9CA3AF;">If a file is corrupt or the wrong beat, reply within 24 hours with your order number.</p>`;

  const branded = buildBrandedEmail({
    subject,
    bodyHtml,
    bodyText: text,
    previewText: `Order ${input.orderNumber} confirmed — Download Your Files in Account`,
  });

  return {
    subject,
    text: branded.text,
    html: branded.html,
    accountUrl,
    /** Stable key so Stripe webhook retries do not duplicate the buyer email. */
    idempotencyKey: `checkout-buyer-order-${input.orderNumber}`,
  };
}
