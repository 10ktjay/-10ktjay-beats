import { connection } from "next/server";
import { sendOwnerAlert } from "@/lib/owner-alerts";
import { createServiceRoleClient } from "@/lib/supabase/admin";

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

/** 1st of the month, 14:00 UTC. Prunes old Stripe event ids only. Audit logs stay. */
export async function GET(request: Request) {
  await connection();
  if (!authorized(request)) {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const admin = createServiceRoleClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - 90);
  const { error, count } = await admin
    .from("stripe_events")
    .delete({ count: "exact" })
    .lt("created_at", cutoff.toISOString());

  const pending = await admin
    .from("reactions")
    .select("id", { count: "exact", head: true })
    .neq("status", "completed");

  const text = [
    "Monthly studio maintenance",
    "",
    error
      ? `Stripe event cleanup skipped: ${error.message}`
      : `Removed ${count ?? 0} Stripe event ids older than 90 days.`,
    `Pending reactions still open: ${pending.count ?? 0}`,
    "Audit logs were not deleted.",
  ].join("\n");

  await sendOwnerAlert({
    kind: "maintenance",
    subject: "Monthly studio maintenance",
    text,
  });
  return Response.json({ ok: true, pruned: count ?? 0 });
}
