import { isEmail } from "@/lib/format";
import { getBookingInbox, sendEmail } from "@/lib/resend";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    email?: unknown;
    offer?: unknown;
  } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const offer = typeof body?.offer === "string" ? body.offer.trim() : "new-drops-first";
  const inbox = getBookingInbox();

  if (!isEmail(email)) {
    return Response.json({ ok: false, error: "Enter a valid email." }, { status: 400 });
  }

  const result = await sendEmail({
    to: inbox,
    replyTo: email,
    subject: `List signup · ${offer}`,
    text: [`New email list signup`, ``, `Email: ${email}`, `Offer: ${offer}`].join("\n"),
  });

  if (!result.ok) {
    return Response.json({ ok: false, error: `Could not subscribe: ${result.error}` }, { status: 502 });
  }

  return Response.json({
    ok: true,
    message: result.stubbed
      ? "You are on the list. (Email stubbed — add RESEND_API_KEY to notify the studio.)"
      : "You are on the list. The studio was notified.",
  });
}
