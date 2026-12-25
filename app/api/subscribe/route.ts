import { isEmail } from "@/lib/format";
import { enforceRateLimit } from "@/lib/rate-limit";
import { issueNewsletterPromo } from "@/lib/newsletter-promo";
import { upsertSubscriber } from "@/lib/newsletter-subscribers";
import { formatOwnerBlock, sendOwnerCopy } from "@/lib/owner-notify";
import { grantFreeMasterCredit } from "@/lib/instant-master-jobs";
import { addResendAudienceContact } from "@/lib/resend-audience";
import { clientIp } from "@/lib/rate-limit";
import { getBookingInbox, sendEmail } from "@/lib/resend";

const OFFER_LABELS: Record<string, string> = {
  "lease-20-percent": "20% off first beat lease",
  "new-drops-first": "New drops first",
  "instant-ai-master": "1 Free AI Master (Newsletter Perk)",
};

function formatExpiryLocal(iso: string) {
  try {
    return new Date(iso).toLocaleString("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/New_York",
    });
  } catch {
    return iso;
  }
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "subscribe", 5, 60 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as {
    email?: unknown;
    offer?: unknown;
  } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const offerKey = typeof body?.offer === "string" ? body.offer.trim() : "new-drops-first";
  const offerLabel = OFFER_LABELS[offerKey] ?? offerKey;
  const inbox = getBookingInbox();

  if (!isEmail(email)) {
    return Response.json({ ok: false, error: "Enter a valid email." }, { status: 400 });
  }

  const saved = await upsertSubscriber(email, offerKey);
  if (!saved.ok) {
    console.error("[subscribe] subscriber upsert", saved.error);
  }
  await addResendAudienceContact(email);
  const perk = await grantFreeMasterCredit({ email, ip: clientIp(request) });
  if (!perk.ok) {
    console.error("[subscribe] free master credit", perk.error);
  }

  const issued = await issueNewsletterPromo(email);
  if (!issued.ok) {
    return Response.json({ ok: false, error: issued.error }, { status: 502 });
  }

  const expiresLabel = formatExpiryLocal(issued.expiresAt);

  if (issued.alreadyIssued) {
    await sendOwnerCopy({
      replyTo: email,
      subject: `List signup (code already active) · ${email}`,
      text: formatOwnerBlock([
        "Newsletter signup — existing 24h code still valid",
        "",
        `Email: ${email}`,
        `Offer: ${offerLabel}`,
        `Code: ${issued.code}`,
        `Expires: ${expiresLabel} ET`,
        `Owner inbox mirror: ${inbox}`,
      ]),
    }).catch(() => undefined);

    return Response.json({
      ok: true,
      message: `You’re already on the list — use code ${issued.code} before it expires (${expiresLabel} ET).`,
      code: issued.code,
      alreadyIssued: true,
    });
  }

  const studioMail = await sendOwnerCopy({
    replyTo: email,
    subject: `Newsletter promo issued · ${issued.code}`,
    text: formatOwnerBlock([
      "New newsletter signup — 24h single-use promo issued",
      "",
      `Email: ${email}`,
      `Offer: ${offerLabel}`,
      `Code: ${issued.code}`,
      `Discount: 20% off`,
      `Expires: ${expiresLabel} ET`,
      `Stripe promo id: ${issued.stripePromoId || "(stub / not created)"}`,
      `Owner inbox mirror: ${inbox}`,
    ]),
  });

  if (!studioMail.ok) {
    return Response.json({ ok: false, error: `Could not subscribe: ${studioMail.error}` }, { status: 502 });
  }

  const confirm = await sendEmail({
    to: email,
    subject: `Your 20% code: ${issued.code} (expires in 24h)`,
    text: [
      "Thanks for joining the 10K UNDERGROUNDMIX list.",
      "",
      `Your one-time promo code: ${issued.code}`,
      "Discount: 20% off",
      `Expires: ${expiresLabel} ET (24 hours from signup)`,
      "",
      "Apply it in the cart before checkout. Single use — once an order completes, the code is spent.",
      "",
      "— 10K UNDERGROUNDMIX",
    ].join("\n"),
  });

  if (!confirm.ok) {
    return Response.json({
      ok: true,
      message: studioMail.stubbed
        ? `You’re on the list. Code ${issued.code} is ready (email stubbed — add RESEND_API_KEY). Expires ${expiresLabel} ET.`
        : `You’re on the list. Your code is ${issued.code} (expires ${expiresLabel} ET). We couldn’t email it — save this code.`,
      code: issued.code,
    });
  }

  return Response.json({
    ok: true,
    message: confirm.stubbed
      ? `You’re on the list. Code ${issued.code} (expires ${expiresLabel} ET). Email stubbed — add RESEND_API_KEY.`
      : `Check your inbox — code ${issued.code} is good for 24 hours (${expiresLabel} ET).`,
    code: issued.code,
  });
}
