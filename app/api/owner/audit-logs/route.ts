import { requireOwnerSession } from "@/lib/auth/require-admin";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createServiceRoleClient } from "@/lib/supabase/admin";

function csvCell(value: unknown) {
  const text = value == null ? "" : typeof value === "string" ? value : JSON.stringify(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const limited = enforceRateLimit(request, "owner-audit", 30, 10 * 60 * 1000);
  if (limited) return limited;

  const auth = await requireOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = createServiceRoleClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
  const action = url.searchParams.get("action")?.trim() ?? "";
  const format = url.searchParams.get("format") === "csv" ? "csv" : "json";

  let query = admin
    .from("audit_logs")
    .select("id,created_at,actor_id,actor_email,actor_role,action,target_type,target_id,before_state,after_state,ip_address,user_agent")
    .order("created_at", { ascending: false })
    .limit(500);
  if (action) query = query.eq("action", action);

  const { data, error } = await query;
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  let rows = data ?? [];
  if (q) {
    rows = rows.filter((row) => {
      const blob = `${row.action} ${row.actor_email ?? ""} ${row.target_type ?? ""} ${row.target_id ?? ""}`.toLowerCase();
      return blob.includes(q);
    });
  }

  if (format === "csv") {
    const header = [
      "created_at",
      "actor_email",
      "actor_role",
      "action",
      "target_type",
      "target_id",
      "ip_address",
      "before_state",
      "after_state",
    ];
    const lines = [
      header.join(","),
      ...rows.map((row) =>
        [
          row.created_at,
          row.actor_email,
          row.actor_role,
          row.action,
          row.target_type,
          row.target_id,
          row.ip_address,
          row.before_state,
          row.after_state,
        ]
          .map(csvCell)
          .join(","),
      ),
    ];
    return new Response(lines.join("\n"), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=audit-logs.csv",
        "cache-control": "no-store",
      },
    });
  }

  return Response.json({ ok: true, logs: rows });
}
