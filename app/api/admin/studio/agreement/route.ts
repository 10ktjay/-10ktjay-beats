import type { SupabaseClient } from "@supabase/supabase-js";
import { writeAuditLog } from "@/lib/audit-log";
import { nextAgreementVersion, sanitizeAgreementBody } from "@/lib/studio/agreement";
import { readBody, text, withAdmin } from "@/lib/studio/route";
import { agreementHash, fail, loadActiveAgreement, mapAgreement, ok } from "@/lib/studio/server-config";

async function payload(admin: SupabaseClient) {
  const [active, versions, acceptances] = await Promise.all([
    loadActiveAgreement(admin),
    admin.from("service_agreements").select("*").order("created_at", { ascending: false }),
    admin.from("agreement_acceptances").select("*").order("accepted_at", { ascending: false }).limit(200),
  ]);
  if (versions.error || acceptances.error) throw new Error((versions.error ?? acceptances.error)!.message);
  return {
    active: { ...active, hash: agreementHash(active) },
    versions: (versions.data ?? []).map((row) => ({ ...mapAgreement(row), isActive: row.is_active === true })),
    acceptances: acceptances.data ?? [],
  };
}

export async function GET() {
  return withAdmin("legal_email", async ({ admin }) => ok(await payload(admin)));
}

/** Publishing always creates a new version so signed text never changes. */
export async function POST(request: Request) {
  return withAdmin("legal_email", async ({ admin, profile }) => {
    const body = await readBody(request);
    const title = text(body.title, 160);
    const content = sanitizeAgreementBody(text(body.body, 60000));
    if (title.length < 3 || content.length < 50) return fail("Add a title and the agreement text.");
    const current = await loadActiveAgreement(admin);
    const { data: rows } = await admin.from("service_agreements").select("version");
    const taken = new Set((rows ?? []).map((r) => String(r.version)));
    let version = text(body.version, 20);
    if (!version) {
      version = nextAgreementVersion(current.version);
      while (taken.has(version)) version = nextAgreementVersion(version);
    }
    if (!/^[A-Za-z0-9._-]{1,20}$/.test(version)) return fail("Use letters, numbers, dots, or dashes for the version.");
    if (taken.has(version)) return fail(`Version ${version} already exists. Choose a new version.`, 409);

    const inserted = await admin
      .from("service_agreements")
      .insert({ version, title, body_markdown_or_html: content, effective_at: new Date().toISOString(), is_active: false });
    if (inserted.error) throw new Error(inserted.error.message);
    const off = await admin.from("service_agreements").update({ is_active: false }).eq("is_active", true);
    if (off.error) throw new Error(off.error.message);
    const on = await admin.from("service_agreements").update({ is_active: true }).eq("version", version);
    if (on.error) {
      await admin.from("service_agreements").update({ is_active: true }).eq("version", current.version);
      throw new Error(on.error.message);
    }
    await writeAuditLog({ actor: profile, action: "studio.agreement.publish", targetType: "service_agreements", targetId: version, before: { version: current.version }, after: { version, title }, request });
    return ok(await payload(admin));
  });
}
