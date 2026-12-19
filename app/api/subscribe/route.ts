import { isEmail } from "@/lib/format";
import { formatOwnerBlock, sendOwnerCopy } from "@/lib/owner-notify";
import { getBookingInbox, sendEmail } from "@/lib/resend";

const OFFER_LABELS: Record<string, string> = {
  "lease-20-percent": "20% off first beat lease",
  "new-drops-first": "New drops first",
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    email?: unknown;
    offer?: unknown;
  } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const offerKey = typeof body?.offer === "string" ? body.offer.trim() : "new-drops-first";
  const offerLabel = OFFER_LABELS[offerKey] ?? offerKey;
  const inbox = getBookingInbox();
  const isDiscountOffer = offerKey === "lease-20-percent";

  if (!isEmail(email)) {
    return Response.json({ ok: false, error: "Enter a valid email." }, { status: 400 });
  }

  const studioMail = await sendOwnerCopy({
    replyTo: email,
    subject: isDiscountOffer ? `20% lease code request · ${email}` : `List signup · ${offerLabel}`,
    text: formatOwnerBlock([
      "New email list signup",
      "",
      `Email: ${email}`,
      `Offer: ${offerLabel}`,
      `Owner inbox mirror: ${inbox}`,
      isDiscountOffer ? "Action: Send this subscriber a 20% discount code for their first beat lease." : null,
    ]),
  });

  if (!studioMail.ok) {
    return Response.json({ ok: false, error: `Could not subscribe: ${studioMail.error}` }, { status: 502 });
  }

  if (isDiscountOffer) {
    const confirm = await sendEmail({
      to: email,
      subject: "Your 20% off first lease code is on the way",
      text: [
        "Thanks for stopping by 10K UNDERGROUNDMIX.",
        "",
        "You asked for 20% off your first beat lease. The studio will email your discount code shortly.",
        "",
        "— 10K UNDERGROUNDMIX",
      ].join("\n"),
    });

    if (!confirm.ok) {
      return Response.json({
        ok: true,
        message: studioMail.stubbed
          ? "You are on the list. (Email stubbed — add RESEND_API_KEY to notify the studio.)"
          : "You are on the list. The studio was notified and will send your 20% code.",
      });
    }

    return Response.json({
      ok: true,
      message: confirm.stubbed
        ? "You are on the list. (Email stubbed — add RESEND_API_KEY to send the 20% code.)"
        : "Check your inbox — confirmation sent. The studio will follow with your 20% lease code.",
    });
  }

  return Response.json({
    ok: true,
    message: studioMail.stubbed
      ? "You are on the list. (Email stubbed — add RESEND_API_KEY to notify the studio.)"
      : "You are on the list. The studio was notified.",
  });
}
