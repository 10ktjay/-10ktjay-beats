import { requireMasterOwnerSession } from "@/lib/auth/require-admin";
import { DEFAULT_SITE_SETTINGS, mergeSettings } from "@/lib/site-cms";
import { createAdminClient } from "@/lib/supabase/admin";

export async function PATCH(request: Request) {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as { settings?: unknown; reset?: boolean } | null;
  if (body?.reset) {
    const { error } = await admin
      .from("site_settings")
      .upsert({ id: "main", settings: DEFAULT_SITE_SETTINGS, updated_at: new Date().toISOString() });
    if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    return Response.json({ ok: true, settings: DEFAULT_SITE_SETTINGS });
  }

  const next = mergeSettings(body?.settings);
  const { error } = await admin
    .from("site_settings")
    .upsert({ id: "main", settings: next, updated_at: new Date().toISOString() });
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, settings: next });
}
