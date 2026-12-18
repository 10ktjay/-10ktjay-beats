import { isEmail } from "@/lib/format";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

  if (!isEmail(email)) {
    return Response.json({ ok: false, error: "Enter a valid email." }, { status: 400 });
  }

  return Response.json({
    ok: true,
    message:
      "You are on the list. A free untagged beat or discount code will send once Resend is connected.",
  });
}
