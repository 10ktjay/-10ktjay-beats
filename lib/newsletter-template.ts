import { BRAND_NAME } from "@/lib/brand";
import {
  buildBrandedEmail,
  escapeEmailHtml,
} from "@/lib/email-template";
import {
  formatAttachmentBytes,
  type ResolvedBroadcastAttachment,
} from "@/lib/newsletter-attachments";

function escapeHtml(value: string) {
  return escapeEmailHtml(value);
}

/** Minimal markdown → safe HTML (paragraphs, bold, italic, links, line breaks). */
export function markdownToSafeHtml(source: string) {
  const escaped = escapeHtml(source.trim());
  const withLinks = escaped.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" style="color:#E11D2E;text-decoration:underline;">$1</a>',
  );
  const withBold = withLinks.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  const withItalic = withBold.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>");
  const paragraphs = withItalic
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 1rem;line-height:1.6;color:#E5E7EB;">${block.replace(/\n/g, "<br/>")}</p>`)
    .join("");
  return paragraphs || `<p style="margin:0;line-height:1.6;color:#E5E7EB;">${withItalic}</p>`;
}

function renderAttachmentCards(attachments: ResolvedBroadcastAttachment[]) {
  if (!attachments.length) return "";
  const cards = attachments
    .map((file) => {
      const sizeLabel = formatAttachmentBytes(file.size);
      return `<tr>
  <td style="padding:0 0 12px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0D0D0D;border:1px solid #2A2A2A;border-left:3px solid #E11D2E;">
      <tr>
        <td style="padding:14px 16px;">
          <p style="margin:0 0 4px;font-size:14px;font-weight:700;color:#FFFFFF;">${escapeHtml(file.filename)}</p>
          <p style="margin:0 0 12px;font-size:12px;color:#9CA3AF;">${escapeHtml(sizeLabel)}</p>
          <a href="${escapeHtml(file.url)}" style="display:inline-block;padding:10px 16px;background:#E11D2E;color:#FFFFFF;font-size:13px;font-weight:700;text-decoration:none;border-radius:4px;">Download</a>
        </td>
      </tr>
    </table>
  </td>
</tr>`;
    })
    .join("");

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:8px 0 0;">
  <tr><td style="padding:0 0 12px;"><p style="margin:0;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#E11D2E;">Downloads</p></td></tr>
  ${cards}
</table>`;
}

export function buildNewsletterEmail(input: {
  subject: string;
  previewText?: string;
  body: string;
  unsubscribeUrl: string;
  siteUrl: string;
  attachments?: ResolvedBroadcastAttachment[];
}) {
  const preview = (input.previewText || "").trim();
  const bodyHtml = markdownToSafeHtml(input.body);
  const attachments = input.attachments ?? [];
  const attachmentHtml = renderAttachmentCards(attachments);
  const plainBody = input.body.trim();
  const plainFiles = attachments.length
    ? [
        "",
        "Downloads:",
        ...attachments.map((file) => `- ${file.filename} (${formatAttachmentBytes(file.size)}): ${file.url}`),
        "",
        "Download links are for newsletter subscribers only.",
      ]
    : [];

  const footerHtml = `${
    attachments.length
      ? `<p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#9CA3AF;">Download links are for newsletter subscribers only.</p>`
      : ""
  }
              <p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#9CA3AF;">
                You’re receiving this because you joined the ${escapeHtml(BRAND_NAME)} list.
              </p>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#9CA3AF;">
                <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:#E11D2E;text-decoration:underline;">Unsubscribe</a>
                ·
                <a href="${escapeHtml(input.siteUrl)}" style="color:#9CA3AF;text-decoration:underline;">Visit site</a>
              </p>`;

  const bodyText = [
    plainBody,
    ...plainFiles,
    "",
    "---",
    `Unsubscribe: ${input.unsubscribeUrl}`,
    `Site: ${input.siteUrl}`,
  ].join("\n");

  return buildBrandedEmail({
    subject: input.subject,
    previewText: preview,
    bodyHtml: `${bodyHtml}${attachmentHtml}`,
    bodyText,
    footerHtml,
  });
}
