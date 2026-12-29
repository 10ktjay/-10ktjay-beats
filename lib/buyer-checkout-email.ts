import { BRAND_NAME } from "@/lib/brand";
import { formatOwnerBlock } from "@/lib/owner-notify";
import { sendEmail } from "@/lib/resend";

/** Fail-soft buyer confirmation after a paid Stripe Checkout session. Never throws. */
export async function sendBuyerCheckoutEmail(input: {
  to: string;
  subject: string;
  lines: Array<string | null | undefined | false>;
  idempotencyKey: string;
  logLabel: string;
}) {
  const to = input.to.trim();
  if (!to) return;
  try {
    const result = await sendEmail({
      to,
      subject: input.subject,
      text: formatOwnerBlock([...input.lines, "", `— ${BRAND_NAME}`]),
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
