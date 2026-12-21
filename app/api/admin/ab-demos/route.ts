import { requireAdminSession } from "@/lib/auth/require-admin";
import { createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { publicUrlForKey } from "@/lib/r2";
import { revalidateStorefront } from "@/lib/revalidate-storefront";

export async function GET() {
  const auth = await requireAdminSession("media_previews");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  if (!hasServiceRoleKey()) {
    return Response.json(
      { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY missing — cannot read ab_demos under RLS." },
      { status: 503 },
    );
  }
  const admin = createServiceRoleClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const full = await admin
    .from("ab_demos")
    .select("id,title,raw_url,master_url,is_active,sort_order,created_at,is_hidden,hidden_at,deleted_at")
    .is("deleted_at", null)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(20);

  if (!full.error) return Response.json({ ok: true, demos: full.data ?? [] });

  const core = await admin
    .from("ab_demos")
    .select("id,title,raw_url,master_url,is_active,sort_order,created_at")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(20);

  if (core.error) return Response.json({ ok: false, error: core.error.message }, { status: 500 });
  return Response.json({ ok: true, demos: core.data ?? [] });
}

/**
 * Accepts JSON after the browser uploaded files via /api/admin/r2/presign → R2 PUT.
 * Body: { title, rawKey, masterKey, rawUrl?, masterUrl? }
 */
export async function POST(request: Request) {
  const auth = await requireAdminSession("media_previews");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  if (!hasServiceRoleKey()) {
    return Response.json(
      { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY missing — cannot write ab_demos (RLS is read-only for clients)." },
      { status: 503 },
    );
  }
  const admin = createServiceRoleClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as {
    title?: string;
    rawKey?: string;
    masterKey?: string;
    rawUrl?: string;
    masterUrl?: string;
  } | null;

  const title = String(body?.title ?? "A/B Monitor").trim() || "A/B Monitor";
  const rawKey = String(body?.rawKey ?? "").trim();
  const masterKey = String(body?.masterKey ?? "").trim();
  if (!rawKey || !masterKey) {
    return Response.json(
      { ok: false, error: "rawKey and masterKey required (upload files via /api/admin/r2/presign first)." },
      { status: 400 },
    );
  }

  const rawUrl = String(body?.rawUrl ?? "").trim() || publicUrlForKey(rawKey) || `r2://${rawKey}`;
  const masterUrl =
    String(body?.masterUrl ?? "").trim() || publicUrlForKey(masterKey) || `r2://${masterKey}`;
  if (!rawUrl || !masterUrl) {
    return Response.json(
      {
        ok: false,
        error: "Media URL missing for uploaded keys. Re-upload via /api/admin/r2/presign.",
      },
      { status: 503 },
    );
  }

  await admin.from("ab_demos").update({ is_active: false }).eq("is_active", true);

  const { data, error } = await admin
    .from("ab_demos")
    .insert({
      title,
      raw_url: rawUrl,
      master_url: masterUrl,
      raw_r2_key: rawKey,
      master_r2_key: masterKey,
      is_active: true,
      sort_order: Math.floor(Date.now() / 1000),
    })
    .select("id,title,raw_url,master_url,is_active,sort_order,created_at")
    .single();

  if (error) return Response.json({ ok: false, error: `Supabase ab_demos insert: ${error.message}` }, { status: 500 });
  revalidateStorefront();
  return Response.json({ ok: true, demo: data });
}
