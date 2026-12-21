import { isEmail } from "@/lib/format";
import { enforceRateLimit } from "@/lib/rate-limit";
import { formatOwnerBlock, sendOwnerCopy } from "@/lib/owner-notify";
import { getBookingInbox } from "@/lib/resend";

const SUBJECTS = new Set([
  "Beat Licensing",
  "Exclusive Rights",
  "Mixing & Mastering",
  "Video / Short-Form Clips",
  "Listen & React",
  "General",
]);

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "contact", 5, 10 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as {
    name?: unknown;
    email?: unknown;
    subject?: unknown;
    message?: unknown;
  } | null;

  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const inbox = getBookingInbox();

  if (name.length < 2) {
    return Response.json({ ok: false, error: "Add your name." }, { status: 400 });
  }
  if (!isEmail(email)) {
    return Response.json({ ok: false, error: "Add a valid email." }, { status: 400 });
  }
  if (!SUBJECTS.has(subject)) {
    return Response.json({ ok: false, error: "Pick a subject." }, { status: 400 });
  }
  if (message.length < 8) {
    return Response.json({ ok: false, error: "Add a short message." }, { status: 400 });
  }

  const result = await sendOwnerCopy({
    replyTo: email,
    subject: `Contact · ${subject} · ${name}`,
    text: formatOwnerBlock([
      "Contact form submission",
      "",
      `From: ${name} <${email}>`,
      `Subject: ${subject}`,
      `Owner inbox mirror: ${inbox}`,
      "",
      message,
    ]),
  });

  if (!result.ok) {
    return Response.json({ ok: false, error: `Could not send email: ${result.error}` }, { status: 502 });
  }

  return Response.json({
    ok: true,
    emailed: !result.stubbed,
    message: result.stubbed
      ? `Message received for ${inbox} (email stubbed — add RESEND_API_KEY to send).`
      : `Message sent to the studio. We'll reply to ${email}.`,
  });
}
