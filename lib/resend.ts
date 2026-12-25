import { Resend } from "resend";
import { STUDIO_EMAIL } from "@/lib/brand";
import { ensureBrandedEmailParts } from "@/lib/email-template";

export type SendEmailAttachment = {
  filename: string;
  content: Buffer | string;
  contentType?: string;
};

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  headers?: Record<string, string>;
  attachments?: SendEmailAttachment[];
  /** Resend idempotency key — safe on Stripe webhook retries. */
  idempotencyKey?: string;
  /** Send the text body as-is (no logo wrapper, no HTML part). */
  plainTextOnly?: boolean;
};

export type SendEmailResult =
  | { ok: true; stubbed: false; id: string | null }
  | { ok: true; stubbed: true; id: null }
  | { ok: false; stubbed: false; error: string };

export type BatchEmailItem = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  headers?: Record<string, string>;
};

export type BatchSendResult = {
  ok: boolean;
  stubbed: boolean;
  sent: number;
  failed: number;
  errors: string[];
};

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
  const branded = input.plainTextOnly
    ? { text: input.text, html: undefined as string | undefined }
    : ensureBrandedEmailParts({
        subject: input.subject,
        text: input.text,
        html: input.html,
      });

  if (!apiKey || !from) {
    console.info("[resend:stub]", {
      from: from || "(missing RESEND_FROM_EMAIL)",
      to: recipients,
      subject: input.subject,
      replyTo: input.replyTo ?? null,
      preview: branded.text.slice(0, 280),
      attachments: input.attachments?.map((file) => file.filename) ?? [],
    });
    return { ok: true, stubbed: true, id: null };
  }

  try {
    const resend = new Resend(apiKey);
    const headers = { ...(input.headers ?? {}) };
    const idempotencyKey = input.idempotencyKey?.trim();
    if (idempotencyKey && !headers["Idempotency-Key"]) {
      headers["Idempotency-Key"] = idempotencyKey;
    }
    const { data, error } = await resend.emails.send(
      {
        from,
        to: recipients,
        subject: input.subject,
        text: branded.text,
        ...(branded.html ? { html: branded.html } : {}),
        replyTo: input.replyTo,
        headers: Object.keys(headers).length ? headers : undefined,
        attachments: input.attachments?.length
          ? input.attachments.map((file) => ({
              filename: file.filename,
              content: file.content,
              contentType: file.contentType,
            }))
          : undefined,
      },
      idempotencyKey ? { idempotencyKey } : undefined,
    );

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

/**
 * Send one email per recipient via Resend batch API (chunks of 100).
 * Never puts multiple subscribers on the same To/Cc/Bcc — each payload is private.
 */
export async function sendEmailBatch(items: BatchEmailItem[]): Promise<BatchSendResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();

  if (!items.length) {
    return { ok: true, stubbed: false, sent: 0, failed: 0, errors: [] };
  }

  if (!apiKey || !from) {
    console.info("[resend:batch:stub]", {
      from: from || "(missing RESEND_FROM_EMAIL)",
      count: items.length,
      subjects: [...new Set(items.map((item) => item.subject))],
    });
    return { ok: true, stubbed: true, sent: items.length, failed: 0, errors: [] };
  }

  const resend = new Resend(apiKey);
  let sent = 0;
  let failed = 0;
  const errors: string[] = [];
  const chunkSize = 100;

  for (let offset = 0; offset < items.length; offset += chunkSize) {
    const chunk = items.slice(offset, offset + chunkSize);
    try {
      const payload = chunk.map((item) => {
        const branded = ensureBrandedEmailParts({
          subject: item.subject,
          text: item.text,
          html: item.html,
        });
        return {
          from,
          to: [item.to],
          subject: item.subject,
          text: branded.text,
          html: branded.html,
          headers: item.headers,
        };
      });
      const { data, error } = await resend.batch.send(payload, { batchValidation: "permissive" });
      if (error) {
        failed += chunk.length;
        errors.push(error.message);
        continue;
      }
      const ids = data?.data ?? [];
      const batchErrors = data && "errors" in data && Array.isArray(data.errors) ? data.errors : [];
      sent += ids.length;
      failed += batchErrors.length;
      for (const row of batchErrors) {
        if (row && typeof row === "object" && "message" in row) {
          errors.push(String((row as { message: string }).message));
        }
      }
      // If API returned fewer ids than chunk without listing errors, count remainder as failed.
      const accounted = ids.length + batchErrors.length;
      if (accounted < chunk.length) {
        failed += chunk.length - accounted;
      }
    } catch (err) {
      failed += chunk.length;
      errors.push(err instanceof Error ? err.message : "Batch send failed.");
    }
  }

  return {
    ok: failed === 0,
    stubbed: false,
    sent,
    failed,
    errors: errors.slice(0, 12),
  };
}

/** @deprecated Prefer sendEmail — kept for older imports. */
export const sendStudioEmail = sendEmail;
