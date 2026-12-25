import { isEmail } from "@/lib/format";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  NEWSLETTER_ALREADY_LOCKED,
  NEWSLETTER_LOCKED_CONFIRMATION,
  NEWSLETTER_WELCOME_SUBJECT,
  NEWSLETTER_WELCOME_TEXT,
} from "@/lib/newsletter-lock";
import { grantFreeMasterCredit } from "@/lib/instant-master-jobs";
import { lockInSubscriber } from "@/lib/newsletter-subscribers";
import { addResendAudienceContact } from "@/lib/resend-audience";
import { clientIp } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/resend";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "newsletter-lock", 8, 60 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

  if (!isEmail(email)) {
    return Response.json({ ok: false, error: "Enter a valid email." }, { status: 400 });
  }

  const saved = await lockInSubscriber(email);
  if (!saved.ok) {
    console.error("[newsletter:lock] subscriber", saved.error);
    return Response.json({ ok: false, error: "Could not save that email. Try again." }, { status: 502 });
  }
  await addResendAudienceContact(email);
  const perk = await grantFreeMasterCredit({ email, ip: clientIp(request) });
  if (!perk.ok) console.error("[newsletter:lock] free master credit", perk.error);

  if (saved.alreadyLockedIn) {
    return Response.json({
      ok: true,
      alreadyLockedIn: true,
      message: NEWSLETTER_ALREADY_LOCKED,
    });
  }

  const welcome = await sendEmail({
    to: email,
    subject: NEWSLETTER_WELCOME_SUBJECT,
    text: NEWSLETTER_WELCOME_TEXT,
    plainTextOnly: true,
    idempotencyKey: `newsletter-lock-${email}`,
  });

  if (!welcome.ok) {
    console.error("[newsletter:lock] welcome email", welcome.error);
    return Response.json({
      ok: true,
      message: "You're locked in. We couldn't send the welcome email — you're still on the list.",
    });
  }

  return Response.json({
    ok: true,
    message: welcome.stubbed
      ? "You're locked in. Welcome email stubbed — add RESEND_API_KEY."
      : NEWSLETTER_LOCKED_CONFIRMATION,
  });
}
