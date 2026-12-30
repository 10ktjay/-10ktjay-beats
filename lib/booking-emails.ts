import { bookingBundleTierLabel } from "@/lib/booking-files";
import {
  isMixMasterBundleId,
  MIX_MASTER_CARD_IDS,
  mixMasterTurnaroundLabel,
  packageTurnaroundLabel,
} from "@/lib/catalog";
import { buildBrandedEmail, escapeEmailHtml } from "@/lib/email-template";
import { formatOwnerBlock, getOwnerRecipients, moneyFromCents } from "@/lib/owner-notify";
import { sendEmail, type SendEmailResult } from "@/lib/resend";
import { isPodcastPackageId, podcastTurnaroundLabel } from "@/lib/podcast";
import { loadStudioConfig } from "@/lib/studio/server-config";
import type { MixPackage } from "@/lib/types";

export type BookingOwnerKind = "paid" | "deposit" | "files";

export type BookingNotifyInput = {
  kind: BookingOwnerKind;
  packageName: string;
  projectName: string;
  returnEmail: string;
  clientName?: string;
  amountCents?: number | null;
  dueTodayCents?: number | null;
  quotedPriceCents?: number | null;
  payment?: "deposit" | "full" | string | null;
  bundleTier?: string;
  downloadUrl?: string | null;
  downloadLabel?: string | null;
  externalLink?: string | null;
  dueDate?: string | null;
  turnaround?: string | null;
  notes?: string | null;
  referenceUrl?: string | null;
  bookingId?: string | null;
  rush?: boolean;
};

export function bookingTurnaroundLabel(pkg: MixPackage) {
  if (pkg.turnaroundLabel) return pkg.turnaroundLabel;
  if (isPodcastPackageId(pkg.id)) return podcastTurnaroundLabel(pkg);
  if (
    pkg.category === "mix" &&
    (MIX_MASTER_CARD_IDS.includes(pkg.id as (typeof MIX_MASTER_CARD_IDS)[number]) || isMixMasterBundleId(pkg.id))
  ) {
    return mixMasterTurnaroundLabel(pkg);
  }
  return packageTurnaroundLabel(pkg);
}

export function bookingOwnerSubject(kind: BookingOwnerKind, packageName: string, projectName: string) {
  const prefix = kind === "paid" ? "[PAID ORDER]" : kind === "deposit" ? "[DEPOSIT]" : "[FILES IN]";
  return `${prefix} ${packageName} — ${projectName}`;
}

function statusLabel(kind: BookingOwnerKind, payment?: string | null) {
  if (kind === "files") return "Client files submitted";
  if (kind === "paid" || payment === "full") return "Paid in full";
  return "50% deposit";
}

function amountLabel(input: BookingNotifyInput) {
  if (typeof input.amountCents === "number" && Number.isFinite(input.amountCents)) {
    return moneyFromCents(input.amountCents);
  }
  if (typeof input.dueTodayCents === "number" && Number.isFinite(input.dueTodayCents)) {
    return moneyFromCents(input.dueTodayCents);
  }
  if (typeof input.quotedPriceCents === "number" && Number.isFinite(input.quotedPriceCents)) {
    return moneyFromCents(input.quotedPriceCents);
  }
  return "—";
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

function mailtoHref(email: string) {
  return `mailto:${encodeURIComponent(email.trim())}`;
}

/** Owner HTML + text for Book Me paid / deposit / files-in notices. Download links only. */
export function buildBookingOwnerEmail(input: BookingNotifyInput) {
  const subject = bookingOwnerSubject(input.kind, input.packageName, input.projectName);
  const status = statusLabel(input.kind, input.payment);
  const amount = amountLabel(input);
  const downloadUrl = safeHttpUrl(input.downloadUrl) || safeHttpUrl(input.externalLink);
  const downloadLabel = input.downloadLabel || (downloadUrl ? "Download Files" : "");
  const externalLink = safeHttpUrl(input.externalLink);
  const referenceUrl = safeHttpUrl(input.referenceUrl);
  const bundleTier = input.bundleTier || "Single";
  const dueDate = (input.dueDate || "").trim();
  const turnaround = (input.turnaround || "").trim();
  const notes = (input.notes || "").trim();
  const returnEmail = input.returnEmail.trim();

  const text = formatOwnerBlock([
    `${status} · ${amount}`,
    `Package: ${input.packageName}`,
    `Bundle tier: ${bundleTier}`,
    `Project / artist: ${input.projectName}`,
    input.clientName ? `Client: ${input.clientName}` : null,
    `Return email: ${returnEmail}`,
    downloadUrl ? `Download Files: ${downloadUrl}` : "Download Files: —",
    externalLink && externalLink !== downloadUrl ? `External link: ${externalLink}` : null,
    dueDate ? `Due date: ${dueDate}${input.rush ? " (rush)" : ""}` : null,
    turnaround ? `Turnaround: ${turnaround}` : null,
    notes ? `Notes: ${notes}` : "Notes: —",
    referenceUrl ? `Reference: ${referenceUrl}` : "Reference: —",
    input.bookingId ? `Booking ID: ${input.bookingId}` : null,
    "",
    "Files are download links only — nothing is attached to this email.",
  ]);

  const downloadButton = downloadUrl
    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 1rem;">
                <tr>
                  <td style="border-radius:4px;background:#E11D2E;">
                    <a href="${escapeEmailHtml(downloadUrl)}" style="display:inline-block;padding:12px 20px;background:#E11D2E;color:#FFFFFF;font-size:14px;font-weight:700;text-decoration:none;border-radius:4px;">Download Files</a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 1rem;font-size:13px;line-height:1.55;color:#9CA3AF;"><a href="${escapeEmailHtml(downloadUrl)}" style="color:#E11D2E;text-decoration:underline;">${escapeEmailHtml(downloadLabel || downloadUrl)}</a></p>`
    : `<p style="margin:0 0 1rem;font-size:13px;line-height:1.55;color:#9CA3AF;">No download link yet.</p>`;

  const bodyHtml = `
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 1.25rem;border:1px solid #2A2A2A;background:#141414;">
                <tr>
                  <td style="padding:16px 18px;">
                    <p style="margin:0 0 0.35rem;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#E11D2E;">${escapeEmailHtml(status)}</p>
                    <p style="margin:0 0 0.75rem;font-size:22px;font-weight:700;line-height:1.3;color:#FFFFFF;">${escapeEmailHtml(amount)}</p>
                    <p style="margin:0 0 0.25rem;line-height:1.6;color:#E5E7EB;"><strong style="color:#FFFFFF;">Package:</strong> ${escapeEmailHtml(input.packageName)}</p>
                    <p style="margin:0 0 0.25rem;line-height:1.6;color:#E5E7EB;"><strong style="color:#FFFFFF;">Bundle tier:</strong> ${escapeEmailHtml(bundleTier)}</p>
                    <p style="margin:0 0 0.25rem;line-height:1.6;color:#E5E7EB;"><strong style="color:#FFFFFF;">Project:</strong> ${escapeEmailHtml(input.projectName)}</p>
                    <p style="margin:0;line-height:1.6;color:#E5E7EB;"><strong style="color:#FFFFFF;">Return email:</strong> <a href="${escapeEmailHtml(mailtoHref(returnEmail))}" style="color:#E11D2E;text-decoration:underline;">${escapeEmailHtml(returnEmail)}</a></p>
                  </td>
                </tr>
              </table>
              ${downloadButton}
              ${
                dueDate || turnaround
                  ? `<p style="margin:0 0 1rem;line-height:1.6;color:#E5E7EB;">${
                      dueDate
                        ? `<strong style="color:#FFFFFF;">Due date:</strong> ${escapeEmailHtml(dueDate)}${input.rush ? " (rush)" : ""}`
                        : ""
                    }${dueDate && turnaround ? "<br/>" : ""}${
                      turnaround ? `<strong style="color:#FFFFFF;">Turnaround:</strong> ${escapeEmailHtml(turnaround)}` : ""
                    }</p>`
                  : ""
              }
              <p style="margin:0 0 0.35rem;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#E11D2E;">Notes</p>
              <p style="margin:0 0 1rem;line-height:1.6;color:#E5E7EB;white-space:pre-wrap;">${escapeEmailHtml(notes || "—")}</p>
              <p style="margin:0 0 0.35rem;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#E11D2E;">Reference</p>
              <p style="margin:0;line-height:1.6;color:#E5E7EB;">${
                referenceUrl
                  ? `<a href="${escapeEmailHtml(referenceUrl)}" style="color:#E11D2E;text-decoration:underline;">${escapeEmailHtml(referenceUrl)}</a>`
                  : "—"
              }</p>
              ${
                externalLink && externalLink !== downloadUrl
                  ? `<p style="margin:1rem 0 0;line-height:1.6;color:#E5E7EB;"><strong style="color:#FFFFFF;">External link:</strong> <a href="${escapeEmailHtml(externalLink)}" style="color:#E11D2E;text-decoration:underline;">${escapeEmailHtml(externalLink)}</a></p>`
                  : ""
              }
              <p style="margin:1rem 0 0;font-size:13px;line-height:1.55;color:#9CA3AF;">Files are download links only. Nothing is attached to this email.</p>`;

  const branded = buildBrandedEmail({
    subject,
    bodyHtml,
    bodyText: text,
    previewText: `${status} · ${input.packageName} · ${input.projectName}`,
  });

  return { subject, text: branded.text, html: branded.html, replyTo: returnEmail };
}

export function buildBookingFilesReceivedEmail(input: {
  clientName: string;
  projectName: string;
  packageName: string;
}) {
  const subject = `Files received · ${input.projectName}`;
  const text = [
    `Thanks ${input.clientName || "there"},`,
    "",
    `10K UNDERGROUNDMIX received your files for ${input.projectName} (${input.packageName}).`,
    "The studio has the download link and will follow up at this email if anything is missing.",
    "",
    "Reply to this message if you need to send an updated link.",
  ].join("\n");
  const branded = buildBrandedEmail({
    subject,
    bodyHtml: `<p style="margin:0 0 1rem;line-height:1.6;color:#E5E7EB;">Thanks ${escapeEmailHtml(input.clientName || "there")},</p>
              <p style="margin:0 0 1rem;line-height:1.6;color:#E5E7EB;">10K UNDERGROUNDMIX received your files for <strong style="color:#FFFFFF;">${escapeEmailHtml(input.projectName)}</strong> (${escapeEmailHtml(input.packageName)}).</p>
              <p style="margin:0;line-height:1.6;color:#E5E7EB;">The studio has the download link and will follow up at this email if anything is missing.</p>`,
    bodyText: text,
    previewText: `Files received for ${input.projectName}`,
  });
  return { subject, text: branded.text, html: branded.html };
}

export async function sendBookingOwnerEmail(input: BookingNotifyInput): Promise<SendEmailResult> {
  const built = buildBookingOwnerEmail(input);
  const { ownerNotifyEmail } = await loadStudioConfig();
  return sendEmail({
    to: ownerNotifyEmail || getOwnerRecipients(),
    subject: built.subject,
    text: built.text,
    html: built.html,
    replyTo: built.replyTo,
  });
}

export function bookingNotifyFromPackage(
  pkg: MixPackage,
  rest: Omit<BookingNotifyInput, "packageName" | "bundleTier" | "turnaround"> & {
    packageName?: string;
    bundleTier?: string;
    turnaround?: string;
  },
): BookingNotifyInput {
  return {
    ...rest,
    packageName: rest.packageName || pkg.name,
    bundleTier: rest.bundleTier || bookingBundleTierLabel(pkg),
    turnaround: rest.turnaround || bookingTurnaroundLabel(pkg),
  };
}
