import { requireOwnerSession } from "@/lib/auth/require-admin";
import { enforceRateLimit } from "@/lib/rate-limit";
import { mapGeminiFailure, preferredGeminiModel, runOwnerAssistant } from "@/lib/owner/assistant";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "owner-assistant", 20, 10 * 60 * 1000);
  if (limited) return limited;

  const auth = await requireOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const body = (await request.json().catch(() => null)) as { message?: unknown } | null;
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (message.length < 2) {
    return Response.json({ ok: false, error: "Ask a question first." }, { status: 400 });
  }

  try {
    const result = await runOwnerAssistant(message);
    if (!result.ok) return Response.json({ ok: false, error: result.error }, { status: result.status });
    return Response.json({ ok: true, reply: result.reply, proposals: result.proposals });
  } catch (err) {
    console.error("[assistant]", err instanceof Error ? err.message : err);
    const mapped = mapGeminiFailure(err, preferredGeminiModel());
    return Response.json({ ok: false, error: mapped.error }, { status: mapped.status });
  }
}
