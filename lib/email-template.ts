import { PRODUCTION_SITE_URL } from "@/lib/site-url";

/** Public absolute logo URL for Resend HTML emails (production CDN / site). */
export const EMAIL_LOGO_URL = `${PRODUCTION_SITE_URL}/brand/email-logo.jpg`;

export const EMAIL_LOGO_ALT = "10K Undergroundmix";

/** Plain-text brand line when HTML is unavailable or as multipart text part. */
export const EMAIL_TEXT_BRAND = "10K Undergroundmix — Audio & Video Production";

export function escapeEmailHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Convert plain text into safe paragraph HTML for the branded card body. */
export function textToEmailHtml(source: string) {
  const escaped = escapeEmailHtml(source.trim());
  if (!escaped) {
    return `<p style="margin:0;line-height:1.6;color:#E5E7EB;"></p>`;
  }
  return escaped
    .split(/\n{2,}/)
    .map(
      (block) =>
        `<p style="margin:0 0 1rem;line-height:1.6;color:#E5E7EB;white-space:pre-wrap;">${block.replace(/\n/g, "<br/>")}</p>`,
    )
    .join("");
}

/** Thin accent bar at top of the card (no logo). */
function accentHeaderHtml() {
  return `<tr>
            <td style="padding:0;background:#0D0D0D;border-bottom:3px solid #E11D2E;font-size:0;line-height:0;height:3px;">&nbsp;</td>
          </tr>`;
}

/** Centered brand logo for the footer (below unsubscribe / notes). */
export function logoFooterHtml() {
  return `<img src="${EMAIL_LOGO_URL}" alt="${escapeEmailHtml(EMAIL_LOGO_ALT)}" width="200" style="max-width:200px;height:auto;display:block;margin:16px auto 0;border:0;outline:none;text-decoration:none;" />`;
}

/**
 * Shared Resend HTML shell: #0D0D0D card with #E11D2E top accent and logo in the footer.
 * All customer and transactional HTML emails should go through this helper.
 */
export function buildBrandedEmail(input: {
  subject: string;
  bodyHtml: string;
  bodyText: string;
  previewText?: string;
  footerHtml?: string;
}) {
  const preview = (input.previewText || "").trim();
  const customFooter = (input.footerHtml || "").trim();
  const footerBlock = `${customFooter}${customFooter ? "\n              " : ""}${logoFooterHtml()}`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${escapeEmailHtml(input.subject)}</title>
  ${preview ? `<span style="display:none!important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;overflow:hidden;">${escapeEmailHtml(preview)}</span>` : ""}
</head>
<body style="margin:0;padding:0;background:#0D0D0D;color:#E5E7EB;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0D0D0D;">
    <tr>
      <td align="center" style="padding:28px 16px;">
        <table role="presentation" width="100%" style="max-width:560px;background:#0D0D0D;border:1px solid #2A2A2A;">
          ${accentHeaderHtml()}
          <tr>
            <td style="padding:24px;background:#0D0D0D;">
              ${input.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 24px 24px;border-top:1px solid #2A2A2A;background:#0D0D0D;">
              ${footerBlock}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const plainBody = input.bodyText.trim();
  const text = plainBody.startsWith(EMAIL_TEXT_BRAND)
    ? plainBody
    : [EMAIL_TEXT_BRAND, "", plainBody].filter((line, index, arr) => !(line === "" && arr[index - 1] === "")).join("\n");

  return { html, text };
}

/** Wrap a plain-text message in the shared branded HTML + text parts. */
export function brandedEmailFromText(input: {
  subject: string;
  text: string;
  previewText?: string;
  footerHtml?: string;
}) {
  return buildBrandedEmail({
    subject: input.subject,
    bodyHtml: textToEmailHtml(input.text),
    bodyText: input.text,
    previewText: input.previewText,
    footerHtml: input.footerHtml,
  });
}

/**
 * Ensure every Resend payload uses the shared logo template.
 * Existing branded HTML (logo URL present) is left intact; plain-text-only sends are wrapped.
 */
export function ensureBrandedEmailParts(input: {
  subject: string;
  text: string;
  html?: string;
}) {
  if (input.html?.includes(EMAIL_LOGO_URL)) {
    const text = input.text.trim().startsWith(EMAIL_TEXT_BRAND)
      ? input.text
      : [EMAIL_TEXT_BRAND, "", input.text.trim()].join("\n");
    return { html: input.html, text };
  }

  if (input.html?.trim()) {
    // Custom HTML without logo — nest body inside the shared shell.
    return buildBrandedEmail({
      subject: input.subject,
      bodyHtml: input.html,
      bodyText: input.text,
    });
  }

  return brandedEmailFromText({ subject: input.subject, text: input.text });
}
