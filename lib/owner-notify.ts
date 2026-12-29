import { STUDIO_EMAIL } from "@/lib/brand";
import { sendEmail, type SendEmailResult } from "@/lib/resend";

const DEFAULT_OWNER = "toryg54@gmail.com";

/** Primary owner inbox for admin copies of every transaction / document. */
export function getOwnerNotificationEmail() {
  return process.env.OWNER_NOTIFICATION_EMAIL?.trim() || DEFAULT_OWNER;
}

/**
 * Optional CC (defaults to studio booking inbox when OWNER_NOTIFICATION_CC is unset
 * and differs from the primary owner address).
 */
export function getOwnerNotificationCc(): string | null {
  const explicit = process.env.OWNER_NOTIFICATION_CC?.trim();
  if (explicit) return explicit;
  const booking =
    process.env.BOOKING_INBOX_EMAIL?.trim() ||
    process.env.BOOKING_NOTIFY_EMAIL?.trim() ||
    STUDIO_EMAIL;
  const owner = getOwnerNotificationEmail().toLowerCase();
  if (booking && booking.toLowerCase() !== owner) return booking;
  return null;
}

export function getOwnerRecipients(): string[] {
  const owner = getOwnerNotificationEmail();
  const cc = getOwnerNotificationCc();
  const list = [owner];
  if (cc && cc.toLowerCase() !== owner.toLowerCase()) list.push(cc);
  return list;
}

/** Send a private owner-only copy. Never put DOB / admin links in buyer emails. */
export async function sendOwnerCopy(input: {
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  /** Book Me paid/deposit/files subjects already carry the inbox prefix. */
  skipAdminPrefix?: boolean;
}): Promise<SendEmailResult> {
  const subject =
    input.skipAdminPrefix || input.subject.startsWith("[ADMIN COPY]")
      ? input.subject
      : `[ADMIN COPY] ${input.subject}`;
  return sendEmail({
    to: getOwnerRecipients(),
    subject,
    text: input.text,
    html: input.html,
    replyTo: input.replyTo,
  });
}

export function moneyFromCents(cents: number | null | undefined) {
  const value = typeof cents === "number" && Number.isFinite(cents) ? cents / 100 : 0;
  return `$${value.toFixed(2)}`;
}

export function formatOwnerBlock(lines: Array<string | null | undefined | false>) {
  return lines.filter((line): line is string => typeof line === "string" && line.length > 0).join("\n");
}
