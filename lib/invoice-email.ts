import { BRAND_NAME } from "@/lib/brand";
import { buildBrandedEmail, escapeEmailHtml } from "@/lib/email-template";
import { moneyFromCents } from "@/lib/owner-notify";
import { sendEmail } from "@/lib/resend";

export type InvoicePaymentStatus =
  | "Paid in Full"
  | "50% Deposit Paid"
  | "50% Deposit Requested"
  | "Payment Requested (Full)"
  | "50% Balance Due";

export type InvoiceLineItem = {
  label: string;
  amountCents: number;
  quantity?: number;
};

export type InvoiceLink = {
  label: string;
  url: string;
};

export type InvoiceEmailInput = {
  invoiceId: string;
  paymentDate: string;
  paymentStatus: InvoicePaymentStatus;
  billedToName: string;
  billedToEmail: string;
  lineItems: InvoiceLineItem[];
  subtotalCents: number;
  discountCents?: number;
  discountLabel?: string;
  amountPaidCents: number;
  remainingBalanceCents?: number;
  receiptUrl?: string | null;
  links?: InvoiceLink[];
  notes?: string[];
  subject?: string;
  previewText?: string;
  /** Optional booking extras. Other checkouts leave these unset. */
  heading?: string;
  showZeroBalance?: boolean;
  sections?: InvoiceSection[];
};

export type InvoiceSection = {
  title: string;
  lines?: string[];
  buttons?: Array<{ label: string; url: string; primary?: boolean }>;
  links?: InvoiceLink[];
};

export function renderEmailSections(sections: InvoiceSection[]) {
  const text: string[] = [];
  const html: string[] = [];
  for (const section of sections) {
    const lines = (section.lines ?? []).filter(Boolean);
    const buttons = (section.buttons ?? []).filter((b) => safeHttpUrl(b.url));
    const links = (section.links ?? []).filter((l) => safeHttpUrl(l.url));
    if (!lines.length && !buttons.length && !links.length) continue;
    text.push("", section.title, ...lines, ...[...buttons, ...links].map((l) => `${l.label}: ${l.url}`));
    html.push(
      `<div style="margin:1.25rem 0 0;"><p style="margin:0 0 0.5rem;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#E11D2E;">${escapeEmailHtml(section.title)}</p>` +
        lines.map((l) => `<p style="margin:0 0 0.4rem;font-size:14px;line-height:1.55;color:#E5E7EB;word-break:break-word;">${escapeEmailHtml(l)}</p>`).join("") +
        (buttons.length
          ? `<p style="margin:0.6rem 0 0.2rem;">${buttons
              .map(
                (b) =>
                  `<a href="${escapeEmailHtml(b.url)}" style="display:inline-block;margin:0 6px 8px 0;padding:10px 16px;border-radius:4px;font-size:13px;font-weight:700;text-decoration:none;color:#FFFFFF;${b.primary ? "background:#E11D2E;border:1px solid #E11D2E;" : "background:#1C1C1C;border:1px solid #444444;"}">${escapeEmailHtml(b.label)}</a>`,
              )
              .join("")}</p>`
          : "") +
        links.map((l) => `<p style="margin:0 0 0.4rem;font-size:13px;line-height:1.5;"><a href="${escapeEmailHtml(l.url)}" style="color:#FF5C6C;text-decoration:underline;">${escapeEmailHtml(l.label)}</a></p>`).join("") +
        `</div>`,
    );
  }
  return { text, html: html.join("") };
}

function safeHttpUrl(value: string | null | undefined) {
  const raw = (value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" || url.protocol === "http:") return url.toString();
  } catch {
    return "";
  }
  return "";
}

function lineAmountLabel(item: InvoiceLineItem) {
  const qty = item.quantity && item.quantity > 1 ? ` × ${item.quantity}` : "";
  return `${item.label}${qty}`;
}

function moneyOrDash(cents: number | null | undefined) {
  return typeof cents === "number" && Number.isFinite(cents) ? moneyFromCents(cents) : "—";
}

/** Shared printable buyer invoice/receipt used by every paid checkout email. */
export function buildInvoiceEmail(input: InvoiceEmailInput) {
  const invoiceId = input.invoiceId.trim() || "Invoice";
  const billedName = input.billedToName.trim() || "Customer";
  const billedEmail = input.billedToEmail.trim();
  const discountCents =
    typeof input.discountCents === "number" && Number.isFinite(input.discountCents) && input.discountCents > 0
      ? Math.round(input.discountCents)
      : 0;
  const remaining =
    typeof input.remainingBalanceCents === "number" &&
    Number.isFinite(input.remainingBalanceCents) &&
    input.remainingBalanceCents > 0
      ? Math.round(input.remainingBalanceCents)
      : 0;
  const receiptUrl = safeHttpUrl(input.receiptUrl);
  const links = (input.links ?? [])
    .map((link) => ({ label: link.label.trim(), url: safeHttpUrl(link.url) }))
    .filter((link) => link.label && link.url);
  const notes = (input.notes ?? []).map((note) => note.trim()).filter(Boolean);
  const subject =
    input.subject?.trim() ||
    `${BRAND_NAME} invoice ${invoiceId} · ${input.paymentStatus}`;
  const previewText =
    input.previewText?.trim() ||
    `${input.paymentStatus} · ${moneyOrDash(input.amountPaidCents)} · ${invoiceId}`;

  const itemText =
    input.lineItems.length > 0
      ? input.lineItems.map((item, index) => {
          return `  ${index + 1}. ${lineAmountLabel(item)} · ${moneyOrDash(item.amountCents)}`;
        })
      : ["  (see payment total)"];

  const heading = input.heading?.trim() || "Invoice / receipt";
  const showBalance = remaining > 0 || input.showZeroBalance === true;
  const sections = renderEmailSections(input.sections ?? []);

  const text = [
    `${BRAND_NAME}`,
    heading,
    "",
    `Invoice: ${invoiceId}`,
    `Payment date: ${input.paymentDate}`,
    `Payment status: ${input.paymentStatus}`,
    "",
    "Billed To",
    billedName,
    billedEmail || null,
    "",
    "Line items",
    ...itemText,
    "",
    `Subtotal: ${moneyOrDash(input.subtotalCents)}`,
    discountCents > 0
      ? `Discount${input.discountLabel ? ` (${input.discountLabel})` : ""}: -${moneyFromCents(discountCents)}`
      : null,
    `Amount paid: ${moneyOrDash(input.amountPaidCents)}`,
    showBalance ? `Remaining balance due: ${moneyFromCents(remaining)}` : null,
    "",
    receiptUrl ? `Stripe receipt: ${receiptUrl}` : null,
    ...links.map((link) => `${link.label}: ${link.url}`),
    notes.length ? "" : null,
    ...notes,
    ...sections.text,
    "",
    "Keep this email as your receipt. You can print it for your records.",
    "",
    `— ${BRAND_NAME}`,
  ]
    .filter((line): line is string => typeof line === "string")
    .join("\n");

  const rowsHtml = input.lineItems.length
    ? input.lineItems
        .map((item) => {
          return `<tr>
              <td style="padding:10px 0;border-bottom:1px solid #2A2A2A;color:#E5E7EB;font-size:14px;line-height:1.5;">${escapeEmailHtml(lineAmountLabel(item))}</td>
              <td style="padding:10px 0;border-bottom:1px solid #2A2A2A;color:#FFFFFF;font-size:14px;line-height:1.5;text-align:right;white-space:nowrap;">${escapeEmailHtml(moneyOrDash(item.amountCents))}</td>
            </tr>`;
        })
        .join("")
    : `<tr><td colspan="2" style="padding:10px 0;color:#9CA3AF;font-size:14px;">See the payment total below.</td></tr>`;

  const totalsRow = (label: string, value: string, emphasize = false) => `<tr>
              <td style="padding:6px 0;color:${emphasize ? "#FFFFFF" : "#9CA3AF"};font-size:14px;line-height:1.5;${emphasize ? "font-weight:700;" : ""}">${escapeEmailHtml(label)}</td>
              <td style="padding:6px 0;color:${emphasize ? "#FFFFFF" : "#E5E7EB"};font-size:14px;line-height:1.5;text-align:right;white-space:nowrap;${emphasize ? "font-weight:700;" : ""}">${escapeEmailHtml(value)}</td>
            </tr>`;

  const linkHtml = [
    receiptUrl
      ? `<p style="margin:0 0 0.5rem;font-size:13px;line-height:1.5;"><a href="${escapeEmailHtml(receiptUrl)}" style="color:#E11D2E;text-decoration:underline;">View Stripe receipt</a></p>`
      : "",
    ...links.map(
      (link) =>
        `<p style="margin:0 0 0.5rem;font-size:13px;line-height:1.5;"><a href="${escapeEmailHtml(link.url)}" style="color:#E11D2E;text-decoration:underline;">${escapeEmailHtml(link.label)}</a></p>`,
    ),
  ]
    .filter(Boolean)
    .join("");

  const bodyHtml = `
              <p style="margin:0 0 0.35rem;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#E11D2E;">${escapeEmailHtml(BRAND_NAME)}</p>
              <p style="margin:0 0 1rem;font-size:22px;font-weight:700;line-height:1.3;color:#FFFFFF;">${escapeEmailHtml(heading)}</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 1.25rem;border:1px solid #2A2A2A;background:#141414;">
                <tr>
                  <td style="padding:16px 18px;">
                    <p style="margin:0 0 0.35rem;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#E11D2E;">${escapeEmailHtml(input.paymentStatus)}</p>
                    <p style="margin:0 0 0.35rem;line-height:1.6;color:#E5E7EB;"><strong style="color:#FFFFFF;">Invoice:</strong> ${escapeEmailHtml(invoiceId)}</p>
                    <p style="margin:0;line-height:1.6;color:#E5E7EB;"><strong style="color:#FFFFFF;">Payment date:</strong> ${escapeEmailHtml(input.paymentDate)}</p>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 0.35rem;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#E11D2E;">Billed To</p>
              <p style="margin:0 0 0.2rem;line-height:1.6;color:#FFFFFF;">${escapeEmailHtml(billedName)}</p>
              <p style="margin:0 0 1.25rem;line-height:1.6;color:#E5E7EB;">${escapeEmailHtml(billedEmail || "—")}</p>
              <p style="margin:0 0 0.35rem;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#E11D2E;">Line items</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 1rem;border-collapse:collapse;">
                ${rowsHtml}
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 1.25rem;border-collapse:collapse;">
                ${totalsRow("Subtotal", moneyOrDash(input.subtotalCents))}
                ${
                  discountCents > 0
                    ? totalsRow(
                        `Discount${input.discountLabel ? ` (${input.discountLabel})` : ""}`,
                        `-${moneyFromCents(discountCents)}`,
                      )
                    : ""
                }
                ${totalsRow("Amount paid", moneyOrDash(input.amountPaidCents), true)}
                ${showBalance ? totalsRow("Remaining balance due", moneyFromCents(remaining), true) : ""}
              </table>
              ${linkHtml}
              ${
                notes.length
                  ? notes
                      .map(
                        (note) =>
                          `<p style="margin:0.75rem 0 0;font-size:13px;line-height:1.55;color:#9CA3AF;">${escapeEmailHtml(note)}</p>`,
                      )
                      .join("")
                  : ""
              }
              ${sections.html}
              <p style="margin:1rem 0 0;font-size:13px;line-height:1.55;color:#9CA3AF;">Keep this email as your receipt. You can print it for your records.</p>`;

  const branded = buildBrandedEmail({
    subject,
    bodyHtml,
    bodyText: text,
    previewText,
  });

  return { subject, text: branded.text, html: branded.html };
}

/** Fail-soft buyer invoice send. Never throws, so a Resend failure cannot roll back a paid order. */
export async function sendBuyerInvoiceEmail(input: {
  to: string;
  invoice: InvoiceEmailInput;
  idempotencyKey: string;
  logLabel: string;
}) {
  const to = input.to.trim();
  if (!to) return;
  try {
    const built = buildInvoiceEmail({
      ...input.invoice,
      billedToEmail: input.invoice.billedToEmail || to,
    });
    const result = await sendEmail({
      to,
      subject: built.subject,
      text: built.text,
      html: built.html,
      idempotencyKey: input.idempotencyKey,
    });
    if (!result.ok) {
      console.error(`[${input.logLabel}] Resend failed`, result.error);
    } else if (result.stubbed) {
      console.info(`[${input.logLabel}] Resend stubbed (missing API key)`);
    }
  } catch (err) {
    console.error(`[${input.logLabel}]`, err instanceof Error ? err.message : err);
  }
}

export function formatInvoiceDate(unixSeconds?: number | null) {
  const ms =
    typeof unixSeconds === "number" && Number.isFinite(unixSeconds) && unixSeconds > 0
      ? unixSeconds * 1000
      : Date.now();
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "long",
    timeZone: "America/New_York",
  }).format(new Date(ms));
}

export function invoiceIdFromSession(prefix: string, sessionId: string) {
  const suffix = (sessionId || "ORDER").slice(-8).toUpperCase();
  return `#10K-${prefix}${suffix}`;
}

export function billedToName(name: string | null | undefined, email: string) {
  const trimmed = (name || "").trim();
  if (trimmed) return trimmed;
  const local = email.split("@")[0]?.trim();
  return local || "Customer";
}

export function metaCents(value: string | undefined) {
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** Podcast terms captured in Stripe metadata at checkout. */
export function podcastInvoiceNotes(metadata: Record<string, string> | null | undefined) {
  if (!metadata?.podcastTier) return [];
  const notes = [`Service: Podcast Editing · ${metadata.podcastTier}`];
  const savings = metaCents(metadata.podcastSavingsCents);
  const compareAt = metaCents(metadata.podcastCompareAtCents);
  if (savings && compareAt && savings > 0) {
    notes.push(
      `Bundle savings: ${moneyFromCents(savings)} compared with ${moneyFromCents(compareAt)} for video and audio booked separately.`,
    );
  }
  if (metadata.podcastTurnaround) notes.push(`Standard turnaround: ${metadata.podcastTurnaround}`);
  if (metadata.podcastRevisions) notes.push(`Revisions: ${metadata.podcastRevisions}`);
  return notes;
}
