import { requireAdminSession } from "@/lib/auth/require-admin";
import { countActiveSubscribers, listSubscribers } from "@/lib/newsletter-subscribers";

export async function GET() {
  const auth = await requireAdminSession("newsletter");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const [active, listed] = await Promise.all([
    countActiveSubscribers(),
    listSubscribers({ includeUnsubscribed: true }),
  ]);

  if (!listed.ok) {
    return Response.json({ ok: false, error: listed.error }, { status: 503 });
  }

  const activeRows = listed.rows.filter((row) => !row.unsubscribed);
  const unsubscribedCount = listed.rows.length - activeRows.length;

  return Response.json({
    ok: true,
    count: active.ok ? active.count : activeRows.length,
    unsubscribedCount,
    ownerEmail: auth.profile.email,
    // Never return unsubscribe_token to the browser list UI.
    subscribers: activeRows.slice(0, 200).map((row) => ({
      id: row.id,
      email: row.email,
      offer: row.offer,
      created_at: row.created_at,
    })),
  });
}
