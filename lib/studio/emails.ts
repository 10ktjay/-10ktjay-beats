import type { SupabaseClient } from "@supabase/supabase-js";
import { buildBrandedEmail, escapeEmailHtml } from "@/lib/email-template";
import { billedToName, formatInvoiceDate, renderEmailSections, sendBuyerInvoiceEmail, buildInvoiceEmail, type InvoiceSection } from "@/lib/invoice-email";
import { formatOwnerBlock, getOwnerRecipients, moneyFromCents } from "@/lib/owner-notify";
import { sendEmail } from "@/lib/resend";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import { calendarLinks, formatSession } from "@/lib/studio/calendar";
import { formatTimestamp, MEETING_PENDING_COPY, PREVIEW_READY_COPY, type StudioConfig } from "@/lib/studio/config";
import { balanceCents, loadPrefs, loadRelated, orderEvent, orderLinks, retentionUntil, updateOrder } from "@/lib/studio/orders";
import { loadStudioConfig, logError } from "@/lib/studio/server-config";
import type { RevisionNote, StudioOrderRow } from "@/lib/studio/types";

type Links = Awaited<ReturnType<typeof orderLinks>>;

const invoiceId = (order: StudioOrderRow) => `BOOK-${order.order_id.slice(0, 8).toUpperCase()}`;

function when(order: StudioOrderRow) {
  if (order.session_start) return `${formatSession(order.session_start, order.timezone)} (${order.timezone})`;
  if (order.schedule_conflict) return "Your selected time was no longer available. The studio will contact you to pick a new time.";
  return order.desired_date ? `Desired delivery date: ${order.desired_date}` : "To be scheduled with the studio.";
}

function meetingLines(order: StudioOrderRow) {
  if (!order.meeting_needed) return ["No call requested."];
  return [
    `Call platform: ${order.meeting_platform || "To be confirmed"}`,
    order.meeting_url ? `Join: ${order.meeting_url}` : MEETING_PENDING_COPY,
    order.meeting_note ? `Your note: ${order.meeting_note}` : "",
  ];
}

function scheduleSections(order: StudioOrderRow, links: Links): InvoiceSection[] {
  const sections: InvoiceSection[] = [
    {
      title: "Session details",
      lines: [`When: ${when(order)}`, ...meetingLines(order)],
      buttons: order.meeting_needed && order.meeting_url ? [{ label: "Join meeting", url: order.meeting_url, primary: true }] : [],
    },
  ];
  const event = orderEvent(order);
  if (event && !event.cancelled) {
    const cal = calendarLinks(event, links.ics);
    sections.push({
      title: "Add to calendar",
      buttons: [
        { label: "Google Calendar", url: cal.google },
        { label: "Apple Calendar", url: cal.apple },
        { label: "Outlook", url: cal.outlook },
        { label: "Yahoo / Other (.ics)", url: cal.other },
      ],
      links: [{ label: "Outlook desktop (.ics)", url: cal.outlookIcs }],
    });
  }
  return sections;
}

function profileSection(links: Links): InvoiceSection {
  return {
    title: "Your booking",
    lines: ["Track progress, watch previews, leave revision notes, and download final files from your booking page."],
    buttons: [{ label: "Open my booking", url: links.order, primary: true }],
    links: [{ label: "View all bookings in my profile", url: links.profile }],
  };
}

function retentionLine(order: StudioOrderRow, config: StudioConfig) {
  const until = retentionUntil(order);
  return until ? `${config.policy.retention} Available through ${formatInvoiceDate(Date.parse(until) / 1000)}.` : config.policy.retention;
}

function simpleEmail(subject: string, heading: string, intro: string[], sections: InvoiceSection[]) {
  const rendered = renderEmailSections(sections);
  const built = buildBrandedEmail({
    subject,
    previewText: intro[0] ?? heading,
    bodyText: [heading, "", ...intro, ...rendered.text].join("\n"),
    bodyHtml:
      `<p style="margin:0 0 1rem;font-size:22px;font-weight:700;line-height:1.3;color:#FFFFFF;">${escapeEmailHtml(heading)}</p>` +
      intro.map((l) => `<p style="margin:0 0 0.75rem;line-height:1.6;color:#E5E7EB;">${escapeEmailHtml(l)}</p>`).join("") +
      rendered.html,
  });
  return { subject, ...built };
}

async function send(to: string, mail: { subject: string; text: string; html: string }, idempotencyKey?: string) {
  try {
    const result = await sendEmail({ to, ...mail, idempotencyKey });
    if (!result.ok) logError("email", result.error);
    return result.ok;
  } catch (err) {
    logError("email", err);
    return false;
  }
}

export async function sendStudioOwnerAlert(input: { subject: string; lines: Array<string | null | false>; replyTo?: string; idempotencyKey?: string }) {
  const config = await loadStudioConfig();
  try {
    const result = await sendEmail({
      to: config.ownerNotifyEmail || getOwnerRecipients(),
      subject: input.subject.slice(0, 200),
      text: formatOwnerBlock(input.lines),
      replyTo: input.replyTo,
      idempotencyKey: input.idempotencyKey,
    });
    if (!result.ok) logError("owner-email", result.error);
    return result.ok;
  } catch (err) {
    logError("owner-email", err);
    return false;
  }
}

/** The single buyer confirmation for a booking. */
export async function sendConfirmationEmail(admin: SupabaseClient, order: StudioOrderRow, extraNotes: string[] = []) {
  try {
    const [links, config, related] = await Promise.all([
      orderLinks(admin, order),
      loadStudioConfig(admin),
      loadRelated(admin, [order.order_id]),
    ]);
    const receipt = related.receipts.get(order.order_id);
    const full = order.payment_status === "paid_in_full";
    const sections: InvoiceSection[] = [
      ...scheduleSections(order, links),
      ...(order.turnaround_label || order.revisions_label
        ? [
            {
              title: order.category === "podcast" ? "Podcast turnaround" : "Turnaround",
              lines: [
                order.turnaround_label ? `Standard turnaround: ${order.turnaround_label}` : "",
                order.revisions_label ? `Revisions: ${order.revisions_label}` : "",
              ],
            },
          ]
        : []),
      { title: "Deposit & delivery policy", lines: [config.policy.deposit, config.policy.balance] },
      ...(receipt
        ? [
            {
              title: "Service agreement",
              lines: [
                `${receipt.title} · Version ${receipt.version}`,
                `Signed by: ${receipt.name} (${receipt.email})`,
                `Accepted: ${formatSession(receipt.acceptedAt)}`,
              ],
              links: [{ label: "Read the agreement you signed", url: `${getConfiguredSiteUrl()}/agreement?v=${encodeURIComponent(receipt.version)}` }],
            },
          ]
        : []),
      profileSection(links),
    ];
    await sendBuyerInvoiceEmail({
      to: order.client_email,
      invoice: {
        heading: "Booking confirmed",
        invoiceId: invoiceId(order),
        paymentDate: formatInvoiceDate(order.paid_at ? Date.parse(order.paid_at) / 1000 : null),
        paymentStatus: full ? "Paid in Full" : "50% Deposit Paid",
        billedToName: billedToName(order.client_name, order.client_email),
        billedToEmail: order.client_email,
        lineItems: order.line_items ?? [],
        subtotalCents: order.subtotal_cents,
        discountCents: order.discount_cents,
        discountLabel: order.promo_code ?? undefined,
        amountPaidCents: order.amount_paid_cents,
        remainingBalanceCents: balanceCents(order),
        showZeroBalance: true,
        receiptUrl: order.receipt_url,
        notes: [`Project: ${order.project_title}`, ...(order.invoice_notes ?? []), ...extraNotes],
        sections,
        subject: `Booking confirmed · ${order.project_title}`,
      },
      idempotencyKey: `studio-confirm-${order.order_id}`,
      logLabel: "buyer-email:booking",
    });
    await updateOrder(admin, order.order_id, { confirmation_sent_at: new Date().toISOString() });
  } catch (err) {
    logError("confirm-email", err);
  }
}

export async function sendUpdatedInvite(admin: SupabaseClient, order: StudioOrderRow) {
  const links = await orderLinks(admin, order);
  return send(
    order.client_email,
    simpleEmail(`Updated invite · ${order.project_title}`, "Your session was updated", [`Hi ${order.client_name || "there"}, here are the latest details for ${order.project_title}.`], [
      ...scheduleSections(order, links),
      profileSection(links),
    ]),
  );
}

export async function sendCancellationEmail(admin: SupabaseClient, order: StudioOrderRow) {
  const [links, config] = await Promise.all([orderLinks(admin, order), loadStudioConfig(admin)]);
  return send(
    order.client_email,
    simpleEmail(
      `Booking cancelled · ${order.project_title}`,
      "Your booking was cancelled",
      [`Hi ${order.client_name || "there"}, your booking for ${order.project_title} (${order.package_name}) was cancelled.`],
      [
        { title: "Details", lines: [order.session_start ? `When: ${when(order)}` : "", `Reason: ${order.cancel_reason || "Not specified"}`] },
        order.session_start
          ? { title: "Calendar", lines: ["Open this cancellation file to remove the session from your calendar."], buttons: [{ label: "Remove from calendar (.ics)", url: links.ics }] }
          : { title: "" },
        { title: "Deposit policy", lines: [config.policy.deposit] },
        { title: "Your booking", links: [{ label: "Open my booking", url: links.order }] },
      ],
    ),
    `studio-cancel-${order.order_id}`,
  );
}

/** Links only to the booking page. Never includes a final file link. */
export async function sendBalanceEmail(admin: SupabaseClient, order: StudioOrderRow, reminder: boolean) {
  const [links, config] = await Promise.all([orderLinks(admin, order), loadStudioConfig(admin)]);
  const amount = moneyFromCents(balanceCents(order));
  return send(
    order.client_email,
    simpleEmail(
      reminder ? `Reminder: balance due · ${order.project_title}` : `Final balance due · ${order.project_title}`,
      order.preview_file_key ? PREVIEW_READY_COPY : "Your final balance is due",
      [
        `Hi ${order.client_name || "there"}, ${reminder ? "this is a reminder that the" : "the"} remaining balance for ${order.project_title} is ${amount}.`,
        order.preview_file_key ? "Watch or listen to your preview on your booking page, then pay the balance to unlock your final files." : "Pay the balance to unlock your final files.",
      ],
      [
        {
          title: "Balance",
          lines: [`Total: ${moneyFromCents(order.total_cents)}`, `Paid: ${moneyFromCents(order.amount_paid_cents)}`, `Balance due: ${amount}`],
          buttons: [{ label: `Pay Remaining 50% Balance · ${amount}`, url: links.pay, primary: true }],
        },
        { title: "Policy", lines: [config.policy.balance] },
      ],
    ),
  );
}

export async function sendBalancePaidEmail(admin: SupabaseClient, order: StudioOrderRow, paidNowCents: number) {
  const [links, config] = await Promise.all([orderLinks(admin, order), loadStudioConfig(admin)]);
  const mail = buildInvoiceEmail({
    heading: "Balance paid — final files unlocked",
    invoiceId: `${invoiceId(order)}-B`,
    paymentDate: formatInvoiceDate(order.paid_in_full_at ? Date.parse(order.paid_in_full_at) / 1000 : null),
    paymentStatus: "Paid in Full",
    billedToName: billedToName(order.client_name, order.client_email),
    billedToEmail: order.client_email,
    lineItems: [{ label: `Remaining balance · ${order.package_name}`, amountCents: paidNowCents }],
    subtotalCents: paidNowCents,
    amountPaidCents: paidNowCents,
    remainingBalanceCents: 0,
    showZeroBalance: true,
    receiptUrl: order.balance_receipt_url,
    notes: [`Project: ${order.project_title}`, `Order total ${moneyFromCents(order.total_cents)} is paid in full.`],
    sections: [
      {
        title: "Final files",
        lines: [order.final_file_key ? "" : "Your files are unlocked and will appear on your booking page as soon as the studio uploads them.", retentionLine(order, config)],
        buttons: [
          { label: "Download Final Files", url: links.download, primary: true },
          { label: "Open my booking", url: links.order },
        ],
      },
    ],
    subject: `Balance paid · ${order.project_title}`,
  });
  const sent = await send(order.client_email, mail, `studio-balance-paid-${order.order_id}`);
  if (sent && order.final_file_key) await updateOrder(admin, order.order_id, { final_email_sent_at: new Date().toISOString() });
  return sent;
}

export async function sendFinalReadyEmail(admin: SupabaseClient, order: StudioOrderRow) {
  if (order.payment_status !== "paid_in_full" || !order.final_file_key) return false;
  const [links, config] = await Promise.all([orderLinks(admin, order), loadStudioConfig(admin)]);
  const sent = await send(
    order.client_email,
    simpleEmail(`Final files ready · ${order.project_title}`, "Your final files are ready", [`Hi ${order.client_name || "there"}, the final files for ${order.project_title} are ready.`], [
      { title: "Final files", lines: [retentionLine(order, config)], buttons: [{ label: "Download Final Files", url: links.download, primary: true }, { label: "Open my booking", url: links.order }] },
    ]),
  );
  if (sent) await updateOrder(admin, order.order_id, { final_email_sent_at: new Date().toISOString() });
  return sent;
}

export async function sendPreviewReadyEmail(admin: SupabaseClient, order: StudioOrderRow) {
  const links = await orderLinks(admin, order);
  return send(
    order.client_email,
    simpleEmail(`Preview ready · ${order.project_title}`, "Your preview is ready", [`Hi ${order.client_name || "there"}, a preview for ${order.project_title} is ready to review.`], [profileSection(links)]),
  );
}

export async function sendRevisionRequestAlert(admin: SupabaseClient, order: StudioOrderRow, notes: RevisionNote[], round: number) {
  const links = await orderLinks(admin, order);
  const over = round > order.revisions_included;
  return sendStudioOwnerAlert({
    subject: `[REVISION NOTES] ${order.package_name} — ${order.project_title}`,
    replyTo: order.client_email,
    idempotencyKey: `studio-revision-${order.order_id}-${round}`,
    lines: [
      `Revision round ${round} of ${order.revisions_included} included${over ? ` (extra revision, +${moneyFromCents(order.extra_revision_cents)})` : ""}`,
      `Client: ${order.client_name} <${order.client_email}>`,
      `Project: ${order.project_title}`,
      `Package: ${order.package_name}`,
      "Notes:",
      ...notes.map((n, i) => `${i + 1}. [${formatTimestamp(n.timestampSeconds)}] ${n.text}`),
      `Open in admin: ${links.admin}`,
    ],
  });
}

export async function sendRevisionReplyEmail(admin: SupabaseClient, order: StudioOrderRow, note: RevisionNote) {
  if (order.user_id && !(await loadPrefs(admin, order.user_id)).emailRevisionReplies) return false;
  const links = await orderLinks(admin, order);
  return send(
    order.client_email,
    simpleEmail(`Studio reply · ${order.project_title}`, "The studio replied to your notes", [`[${formatTimestamp(note.timestampSeconds)}] ${note.text}`], [profileSection(links)]),
  );
}
