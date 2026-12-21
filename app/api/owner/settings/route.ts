import { requireAnyPermission } from "@/lib/auth/require-admin";
import { defaultMasterSale, DEFAULT_SITE_SETTINGS, mergeSettings } from "@/lib/site-cms";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidateStorefront } from "@/lib/revalidate-storefront";

export async function PATCH(request: Request) {
  const auth = await requireAnyPermission(["pricing_edit","homepage","legal_email"]);
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as { settings?: unknown; reset?: boolean } | null;
  if (body?.reset) {
    const resetSettings = { ...DEFAULT_SITE_SETTINGS, master_sale: defaultMasterSale() };
    const { error } = await admin
      .from("site_settings")
      .upsert({ id: "main", settings: resetSettings, updated_at: new Date().toISOString() });
    if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    revalidateStorefront();
    return Response.json({ ok: true, settings: resetSettings });
  }

  const next = mergeSettings(body?.settings);
  const { error } = await admin
    .from("site_settings")
    .upsert({ id: "main", settings: next, updated_at: new Date().toISOString() });
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  revalidateStorefront();
  return Response.json({ ok: true, settings: next });
}
