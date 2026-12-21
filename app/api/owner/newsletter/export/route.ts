import { requireAdminSession } from "@/lib/auth/require-admin";
import { listSubscribers, subscribersToCsv } from "@/lib/newsletter-subscribers";

export async function GET() {
  const auth = await requireAdminSession("newsletter");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const listed = await listSubscribers({ includeUnsubscribed: true });
  if (!listed.ok) {
    return Response.json({ ok: false, error: listed.error }, { status: 503 });
  }

  const csv = subscribersToCsv(listed.rows);
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="newsletter-subscribers-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
