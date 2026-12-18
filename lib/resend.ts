import { Resend } from "resend";
import { STUDIO_EMAIL } from "@/lib/brand";

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  text: string;
  replyTo?: string;
};

export type SendEmailResult =
  | { ok: true; stubbed: false; id: string | null }
  | { ok: true; stubbed: true; id: null }
  | { ok: false; stubbed: false; error: string };

/** Inbox for studio notifications (bookings, contact, reactions). */
export function getBookingInbox() {
  return (
    process.env.BOOKING_INBOX_EMAIL?.trim() ||
    process.env.BOOKING_NOTIFY_EMAIL?.trim() ||
    STUDIO_EMAIL
  );
}

export function isResendConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.RESEND_FROM_EMAIL?.trim());
}

/**
 * Send via Resend when RESEND_API_KEY + RESEND_FROM_EMAIL are set.
 * If the key is missing, logs a local stub and returns success so API routes keep working.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  const recipients = Array.isArray(input.to) ? input.to : [input.to];

  if (!apiKey || !from) {
    console.info("[resend:stub]", {
      from: from || "(missing RESEND_FROM_EMAIL)",
      to: recipients,
      subject: input.subject,
      replyTo: input.replyTo ?? null,
      preview: input.text.slice(0, 280),
    });
    return { ok: true, stubbed: true, id: null };
  }

  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from,
      to: recipients,
      subject: input.subject,
      text: input.text,
      replyTo: input.replyTo,
    });

    if (error) {
      console.error("[resend:error]", error.message);
      return { ok: false, stubbed: false, error: error.message };
    }

    return { ok: true, stubbed: false, id: data?.id ?? null };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Resend request failed.";
    console.error("[resend:error]", message);
    return { ok: false, stubbed: false, error: message };
  }
}

/** @deprecated Prefer sendEmail — kept for older imports. */
export const sendStudioEmail = sendEmail;
