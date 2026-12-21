import { requireOwnerSession } from "@/lib/auth/require-admin";
import { writeAuditLog } from "@/lib/audit-log";
import { enforceRateLimit } from "@/lib/rate-limit";
import { applyAssistantAction, parseAction } from "@/lib/owner/assistant-actions";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "owner-assistant-confirm", 20, 10 * 60 * 1000);
  if (limited) return limited;

  const auth = await requireOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const body = (await request.json().catch(() => null)) as { action?: unknown; payload?: unknown } | null;
  const parsed = parseAction(String(body?.action ?? ""), body?.payload);
  if (!parsed.ok) return Response.json({ ok: false, error: parsed.error }, { status: 400 });

  const actor = { id: auth.profile.id, email: auth.profile.email, role: auth.profile.role };
  const result = await applyAssistantAction({
    action: parsed.action,
    data: parsed.data,
    actor,
    request,
    ownerEmail: auth.profile.email,
  });
  if (!result.ok) {
    await writeAuditLog({
      actor,
      action: `${parsed.action}.failed`,
      after: { error: result.error },
      request,
    });
    return Response.json({ ok: false, error: result.error }, { status: 400 });
  }
  return Response.json({ ok: true, message: result.message });
}
