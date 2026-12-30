import { writeAuditLog } from "@/lib/audit-log";
import { UUID_RE } from "@/lib/studio/orders";
import { withAdmin } from "@/lib/studio/route";
import { agreementHash, fail, mapAgreement, NO_STORE } from "@/lib/studio/server-config";

const COLUMNS = ["id", "order_id", "agreement_version", "accepted_by_name", "accepted_by_email", "accepted_at", "ip_address", "user_agent", "agreement_snapshot_hash", "hash_verified"];

function cell(value: unknown) {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  return withAdmin("legal_email", async ({ admin, profile }) => {
    const params = new URL(request.url).searchParams;
    const orderId = params.get("order");
    let query = admin.from("agreement_acceptances").select("*").order("accepted_at", { ascending: false }).limit(5000);
    if (orderId) {
      if (!UUID_RE.test(orderId)) return fail("Not found.", 404);
      query = query.eq("order_id", orderId);
    }
    const [rows, versions] = await Promise.all([query, admin.from("service_agreements").select("*")]);
    if (rows.error || versions.error) throw new Error((rows.error ?? versions.error)!.message);
    const agreements = new Map((versions.data ?? []).map((row) => [String(row.version), mapAgreement(row)]));
    const records = (rows.data ?? []).map((row) => {
      const agreement = agreements.get(String(row.agreement_version));
      return { ...row, hash_verified: Boolean(agreement && agreementHash(agreement) === row.agreement_snapshot_hash) } as Record<string, unknown>;
    });
    await writeAuditLog({ actor: profile, action: "studio.agreement.export", targetType: "agreement_acceptances", targetId: orderId ?? "all", request });
    const headers = (type: string, name: string) => ({ ...NO_STORE, "Content-Type": type, "Content-Disposition": `attachment; filename="${name}"` });
    if (orderId || params.get("format") === "json") {
      if (orderId && !records.length) return fail("No acceptance found.", 404);
      const proof = records.map((r) => ({ ...r, agreement: agreements.get(String(r.agreement_version)) ?? null }));
      return new Response(JSON.stringify({ exported_at: new Date().toISOString(), hash_algorithm: "sha256(version\\ntitle\\nbody)", acceptances: proof }, null, 2), {
        headers: headers("application/json", `agreement-proof-${orderId ?? "all"}.json`),
      });
    }
    const csv = [COLUMNS.join(","), ...records.map((r) => COLUMNS.map((c) => cell(r[c])).join(","))].join("\r\n");
    return new Response(csv, { headers: headers("text/csv; charset=utf-8", "agreement-acceptances.csv") });
  });
}
