import { STUDIO_EMAIL } from "@/lib/catalog";
import { isEmail } from "@/lib/format";

const SUBJECTS = new Set([
  "Beat Licensing",
  "Exclusive Rights",
  "Mixing & Mastering",
  "Listen & React",
  "General",
]);

export async function POST(request: Request) {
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

  console.info("[contact]", { name, email, subject, notify: STUDIO_EMAIL, messageLength: message.length });

  return Response.json({
    ok: true,
    message: `Message received. A notice would go to ${STUDIO_EMAIL} once Resend is connected.`,
  });
}
