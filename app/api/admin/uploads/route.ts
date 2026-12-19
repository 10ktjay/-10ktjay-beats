import { requireAdminSession } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { uploadToR2, type R2Folder } from "@/lib/r2";

const KINDS = ["beat", "pack", "vault", "photo"] as const;
type UploadKind = (typeof KINDS)[number];

function folderFor(kind: UploadKind): R2Folder {
  if (kind === "beat") return "beats";
  if (kind === "pack") return "packs";
  if (kind === "vault") return "vault";
  return "covers";
}

export async function GET() {
  const auth = await requireAdminSession("manage_uploads");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { data, error } = await admin
    .from("uploads")
    .select("id,kind,title,metadata,r2_key,cover_url,preview_url,status,created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, uploads: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireAdminSession("manage_uploads");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const form = await request.formData();
  const kind = String(form.get("kind") ?? "").trim() as UploadKind;
  const title = String(form.get("title") ?? "").trim();
  const status = String(form.get("status") ?? "draft").trim() === "published" ? "published" : "draft";
  const metadataRaw = String(form.get("metadata") ?? "{}");
  const file = form.get("file");
  const cover = form.get("cover");
  const preview = form.get("preview");

  if (!KINDS.includes(kind)) return Response.json({ ok: false, error: "Invalid kind." }, { status: 400 });
  if (title.length < 2) return Response.json({ ok: false, error: "Title required." }, { status: 400 });

  let metadata: Record<string, unknown> = {};
  try {
    metadata = JSON.parse(metadataRaw) as Record<string, unknown>;
  } catch {
    return Response.json({ ok: false, error: "metadata must be JSON." }, { status: 400 });
  }

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  let r2Key: string | null = null;
  let previewUrl: string | null = null;
  let coverUrl: string | null = null;

  if (file instanceof File && file.size > 0) {
    const uploaded = await uploadToR2(file, folderFor(kind));
    if (!uploaded.ok) return Response.json({ ok: false, error: uploaded.error }, { status: 502 });
    r2Key = uploaded.key;
    previewUrl = uploaded.url;
  }

  if (preview instanceof File && preview.size > 0) {
    const uploaded = await uploadToR2(preview, folderFor(kind));
    if (!uploaded.ok) return Response.json({ ok: false, error: uploaded.error }, { status: 502 });
    previewUrl = uploaded.url ?? previewUrl;
    metadata.preview_r2_key = uploaded.key;
  }

  if (cover instanceof File && cover.size > 0) {
    const uploaded = await uploadToR2(cover, "covers");
    if (!uploaded.ok) return Response.json({ ok: false, error: uploaded.error }, { status: 502 });
    coverUrl = uploaded.url;
    metadata.cover_r2_key = uploaded.key;
  }

  const { data, error } = await admin
    .from("uploads")
    .insert({
      uploader_id: auth.profile.id,
      kind,
      title,
      metadata,
      r2_key: r2Key,
      cover_url: coverUrl,
      preview_url: previewUrl,
      status,
    })
    .select("id,kind,title,status,created_at")
    .single();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  if (kind === "beat" && status === "published") {
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `beat-${Date.now()}`;
    try {
      await admin.from("beats").upsert(
        {
          title,
          slug,
          genre: String(metadata.genre ?? "Trap"),
          mood: String(metadata.mood ?? "Dark"),
          bpm: Number(metadata.bpm) || 140,
          key: String(metadata.key ?? "Am"),
          price_basic: Number(metadata.price_basic) || 29.99,
          price_premium: Number(metadata.price_premium) || 99.99,
          price_exclusive: Number(metadata.price_exclusive) || 499,
          cover_url: coverUrl,
          preview_url: previewUrl,
        },
        { onConflict: "slug" },
      );
    } catch {
      /* beats table optional until migrated */
    }
  }

  if (kind === "vault" && status === "published") {
    try {
      await admin.from("releases").insert({
        creator_id: auth.profile.id,
        title,
        type: String(metadata.release_type ?? "beat_tape"),
        cover_url: coverUrl,
        release_date: new Date().toISOString().slice(0, 10),
        min_tier: String(metadata.min_tier ?? "free"),
        is_published: true,
      });
    } catch {
      /* releases table optional until migrated */
    }
  }

  return Response.json({ ok: true, upload: data });
}
