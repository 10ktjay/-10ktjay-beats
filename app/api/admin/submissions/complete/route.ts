import { requireAdminSession, requireMasterOwnerSession } from "@/lib/auth/require-admin";
import { canAccessAdminTab, isOwnerAccount } from "@/lib/auth/permissions";
import { createAdminClient, createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import type { HubKind } from "@/lib/hub";

/**
 * Mark a hub submission completed via service role so client RLS cannot block the write.
 * Accepts Master Owner or submissions/live desk permission holders.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    id?: string;
    kind?: HubKind;
  } | null;

  const id = body?.id?.trim();
  const kind = body?.kind;
  if (!id || !kind) {
    return Response.json({ ok: false, error: "id and kind are required." }, { status: 400 });
  }
  if (kind !== "reaction" && kind !== "qa" && kind !== "story") {
    return Response.json({ ok: false, error: "kind must be reaction, qa, or story." }, { status: 400 });
  }

  const ownerAuth = await requireMasterOwnerSession();
  let profile = ownerAuth.ok ? ownerAuth.profile : null;
  if (!ownerAuth.ok) {
    const adminAuth = await requireAdminSession();
    if (!adminAuth.ok) {
      return Response.json({ ok: false, error: adminAuth.error }, { status: adminAuth.status });
    }
    const access = { email: adminAuth.profile.email, permissions: adminAuth.profile.permissions };
    const allowed =
      isOwnerAccount({ email: adminAuth.profile.email, role: adminAuth.profile.role }) ||
      canAccessAdminTab(access, "submissions") ||
      canAccessAdminTab(access, "live");
    if (!allowed) {
      return Response.json({ ok: false, error: "Owner or Live Desk permission required." }, { status: 403 });
    }
    profile = adminAuth.profile;
  }

  if (!hasServiceRoleKey()) {
    return Response.json(
      {
        ok: false,
        error: "SUPABASE_SERVICE_ROLE_KEY is missing on the server — Mark Completed cannot update the database.",
      },
      { status: 503 },
    );
  }

  const admin = createServiceRoleClient() ?? createAdminClient();
  if (!admin) {
    return Response.json({ ok: false, error: "Admin database client unavailable." }, { status: 503 });
  }

  const now = new Date().toISOString();
  const table =
    kind === "reaction" ? "reactions" : kind === "qa" ? "qa_questions" : "anonymous_stories";

  const { data, error } = await admin
    .from(table)
    .update({ status: "completed", completed_at: now })
    .eq("id", id)
    .select("id,status,completed_at")
    .maybeSingle();

  if (error) {
    console.error("[submissions:complete]", error.message);
    return Response.json(
      {
        ok: false,
        error:
          error.message.includes("check constraint") || error.message.includes("violates check")
            ? "Database rejected status “completed”. Run the submissions_update_rls SQL migration in Supabase, then try again."
            : "Could not mark that submission completed. Try again.",
      },
      { status: 500 },
    );
  }

  if (!data) {
    return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
  }

  return Response.json({
    ok: true,
    id: data.id,
    kind,
    status: "completed",
    completedAt: data.completed_at ?? now,
    actor: profile?.email ?? null,
  });
}
