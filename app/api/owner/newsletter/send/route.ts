import { requireMasterOwnerSession } from "@/lib/auth/require-admin";
import {
  parseBroadcastAttachments,
  resolveBroadcastAttachments,
} from "@/lib/newsletter-attachments";
import { buildNewsletterEmail } from "@/lib/newsletter-template";
import { listSubscribers } from "@/lib/newsletter-subscribers";
import { getBookingInbox, sendEmail, sendEmailBatch } from "@/lib/resend";
import { getConfiguredSiteUrl } from "@/lib/site-url";

type SendBody = {
  mode?: unknown;
  subject?: unknown;
  previewText?: unknown;
  body?: unknown;
  attachments?: unknown;
};

export async function POST(request: Request) {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const payload = (await request.json().catch(() => null)) as SendBody | null;
  const mode = payload?.mode === "test" || payload?.mode === "all" ? payload.mode : null;
  const subject = typeof payload?.subject === "string" ? payload.subject.trim() : "";
  const previewText = typeof payload?.previewText === "string" ? payload.previewText.trim() : "";
  const body = typeof payload?.body === "string" ? payload.body.trim() : "";
  const attachmentInputs = parseBroadcastAttachments(payload?.attachments);

  if (!mode) {
    return Response.json({ ok: false, error: "Choose Send Test or Send to All." }, { status: 400 });
  }
  if (subject.length < 2) {
    return Response.json({ ok: false, error: "Subject is required." }, { status: 400 });
  }
  if (body.length < 2) {
    return Response.json({ ok: false, error: "Message body is required." }, { status: 400 });
  }

  const siteUrl = getConfiguredSiteUrl();
  const attachments = await resolveBroadcastAttachments(attachmentInputs);
  if (attachmentInputs.length && attachments.length !== attachmentInputs.length) {
    return Response.json(
      {
        ok: false,
        error:
          "Could not resolve one or more attachment download URLs. Check R2 public URL or signed download setup.",
      },
      { status: 502 },
    );
  }

  if (mode === "test") {
    const to = auth.profile.email || getBookingInbox();
    if (!to) {
      return Response.json({ ok: false, error: "No owner email on file for the test send." }, { status: 400 });
    }
    const rendered = buildNewsletterEmail({
      subject: `[TEST] ${subject}`,
      previewText,
      body,
      unsubscribeUrl: `${siteUrl}/api/newsletter/unsubscribe?token=test`,
      siteUrl,
      attachments,
    });
    const result = await sendEmail({
      to,
      subject: `[TEST] ${subject}`,
      text: rendered.text,
      html: rendered.html,
      headers: {
        "List-Unsubscribe": `<${siteUrl}/api/newsletter/unsubscribe?token=test>`,
      },
    });
    if (!result.ok) {
      return Response.json({ ok: false, error: result.error, sent: 0, failed: 1 }, { status: 502 });
    }
    return Response.json({
      ok: true,
      stubbed: result.stubbed,
      mode: "test",
      sent: 1,
      failed: 0,
      recipientCount: 1,
      attachmentCount: attachments.length,
      message: result.stubbed
        ? `Test stubbed to ${to} (add RESEND_API_KEY + RESEND_FROM_EMAIL).`
        : `Test sent to ${to}${attachments.length ? ` with ${attachments.length} file(s)` : ""}.`,
    });
  }

  const listed = await listSubscribers({ includeUnsubscribed: false });
  if (!listed.ok) {
    return Response.json({ ok: false, error: listed.error }, { status: 503 });
  }

  const recipients = listed.rows;
  if (!recipients.length) {
    return Response.json({ ok: false, error: "No active subscribers to send to." }, { status: 400 });
  }

  const items = recipients.map((row) => {
    const unsubscribeUrl = `${siteUrl}/api/newsletter/unsubscribe?token=${encodeURIComponent(row.unsubscribe_token)}`;
    const rendered = buildNewsletterEmail({
      subject,
      previewText,
      body,
      unsubscribeUrl,
      siteUrl,
      attachments,
    });
    return {
      to: row.email,
      subject,
      text: rendered.text,
      html: rendered.html,
      headers: {
        "List-Unsubscribe": `<${unsubscribeUrl}>`,
      },
    };
  });

  const batch = await sendEmailBatch(items);
  return Response.json({
    ok: batch.ok || batch.sent > 0,
    stubbed: batch.stubbed,
    mode: "all",
    sent: batch.sent,
    failed: batch.failed,
    recipientCount: recipients.length,
    attachmentCount: attachments.length,
    errors: batch.errors,
    message: batch.stubbed
      ? `Broadcast stubbed to ${recipients.length} subscriber(s) (add RESEND_API_KEY + RESEND_FROM_EMAIL).`
      : `Broadcast finished: ${batch.sent} sent / ${batch.failed} failed of ${recipients.length}${
          attachments.length ? ` · ${attachments.length} file(s)` : ""
        }.`,
  });
}
