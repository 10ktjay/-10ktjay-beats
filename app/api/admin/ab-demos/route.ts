import { requireMasterOwnerSession } from "@/lib/auth/require-admin";
import { uploadToR2 } from "@/lib/r2";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { data, error } = await admin
    .from("ab_demos")
    .select("id,title,raw_url,master_url,is_active,created_at")
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, demos: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const form = await request.formData();
  const title = String(form.get("title") ?? "A/B Monitor").trim() || "A/B Monitor";
  const rawFile = form.get("raw");
  const masterFile = form.get("master");

  if (!(rawFile instanceof File) || rawFile.size === 0) {
    return Response.json({ ok: false, error: "Deck A (Raw) audio file required." }, { status: 400 });
  }
  if (!(masterFile instanceof File) || masterFile.size === 0) {
    return Response.json({ ok: false, error: "Deck B (Mastered) audio file required." }, { status: 400 });
  }

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const rawUpload = await uploadToR2(rawFile, "ab-demos");
  if (!rawUpload.ok) return Response.json({ ok: false, error: rawUpload.error }, { status: 502 });
  const masterUpload = await uploadToR2(masterFile, "ab-demos");
  if (!masterUpload.ok) return Response.json({ ok: false, error: masterUpload.error }, { status: 502 });

  if (!rawUpload.url || !masterUpload.url) {
    return Response.json(
      { ok: false, error: "R2 upload succeeded but R2_PUBLIC_URL is missing — set a public base URL." },
      { status: 400 },
    );
  }

  // Deactivate previous active demos so the dual-deck uses the newest pair.
  await admin.from("ab_demos").update({ is_active: false }).eq("is_active", true);

  const { data, error } = await admin
    .from("ab_demos")
    .insert({
      title,
      raw_url: rawUpload.url,
      master_url: masterUpload.url,
      raw_r2_key: rawUpload.key,
      master_r2_key: masterUpload.key,
      is_active: true,
    })
    .select("id,title,raw_url,master_url,is_active,created_at")
    .single();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, demo: data });
}
