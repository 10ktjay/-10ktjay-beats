import { requireMasterOwnerSession } from "@/lib/auth/require-admin";
import { uploadToR2 } from "@/lib/r2";
import {
  defaultAspectForCategory,
  isVideoAspect,
  isVideoPreviewCategory,
} from "@/lib/video-previews";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const { data, error } = await admin
    .from("video_previews")
    .select("id,title,category,aspect_ratio,video_url,thumbnail_url,is_featured,created_at,r2_key")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, previews: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireMasterOwnerSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const form = await request.formData();
  const title = String(form.get("title") ?? "").trim();
  const categoryRaw = String(form.get("category") ?? "clip").trim();
  const aspectRaw = String(form.get("aspect") ?? "").trim();
  const videoUrlField = String(form.get("videoUrl") ?? "").trim();
  const featured = String(form.get("featured") ?? "true") !== "false";
  const file = form.get("file");
  const thumb = form.get("thumbnail");

  if (title.length < 2) return Response.json({ ok: false, error: "Title required." }, { status: 400 });
  if (!isVideoPreviewCategory(categoryRaw)) {
    return Response.json({ ok: false, error: "Invalid category." }, { status: 400 });
  }

  const aspect = isVideoAspect(aspectRaw) ? aspectRaw : defaultAspectForCategory(categoryRaw);

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  let videoUrl = videoUrlField;
  let r2Key: string | null = null;
  let thumbnailUrl: string | null = null;

  if (file instanceof File && file.size > 0) {
    const type = file.type || "";
    if (!type.includes("video") && !/\.(mp4|webm)$/i.test(file.name)) {
      return Response.json({ ok: false, error: "Upload an MP4 or WebM file." }, { status: 400 });
    }
    const uploaded = await uploadToR2(file, "videos");
    if (!uploaded.ok) return Response.json({ ok: false, error: uploaded.error }, { status: 502 });
    r2Key = uploaded.key;
    videoUrl = uploaded.url || videoUrl;
    if (!videoUrl) {
      return Response.json(
        { ok: false, error: "R2 uploaded but R2_PUBLIC_URL is missing — set a public URL or paste a Video URL." },
        { status: 400 },
      );
    }
  }

  if (!videoUrl) {
    return Response.json({ ok: false, error: "Provide a video file or Video URL." }, { status: 400 });
  }

  if (thumb instanceof File && thumb.size > 0) {
    const uploaded = await uploadToR2(thumb, "covers");
    if (!uploaded.ok) return Response.json({ ok: false, error: uploaded.error }, { status: 502 });
    thumbnailUrl = uploaded.url;
  }

  const { data, error } = await admin
    .from("video_previews")
    .insert({
      title,
      category: categoryRaw,
      aspect_ratio: aspect,
      video_url: videoUrl,
      thumbnail_url: thumbnailUrl,
      r2_key: r2Key,
      is_featured: featured,
    })
    .select("id,title,category,aspect_ratio,video_url,thumbnail_url,is_featured,created_at")
    .single();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, preview: data });
}
