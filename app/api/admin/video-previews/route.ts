import { requireAdminSession } from "@/lib/auth/require-admin";
import {
  defaultAspectForCategory,
  isVideoAspect,
  isVideoPreviewCategory,
} from "@/lib/video-previews";
import { createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { publicUrlForKey } from "@/lib/r2";
import { revalidateStorefront } from "@/lib/revalidate-storefront";

export async function GET() {
  const auth = await requireAdminSession("media_previews");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  if (!hasServiceRoleKey()) {
    return Response.json(
      { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY missing — cannot list video_previews under RLS." },
      { status: 503 },
    );
  }
  const admin = createServiceRoleClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const selectFull =
    "id,title,category,aspect_ratio,video_url,thumbnail_url,is_featured,sort_order,created_at,r2_key,case_format,case_deliverables,case_turnaround,case_result,og_title,og_description,og_image_url,is_hidden,hidden_at,deleted_at";
  const selectCore =
    "id,title,category,aspect_ratio,video_url,thumbnail_url,is_featured,sort_order,created_at,r2_key,case_format,case_deliverables,case_turnaround,case_result,og_title,og_description,og_image_url";

  const full = await admin
    .from("video_previews")
    .select(selectFull)
    .is("deleted_at", null)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(100);

  if (!full.error) return Response.json({ ok: true, previews: full.data ?? [] });

  const core = await admin
    .from("video_previews")
    .select(selectCore)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(100);

  if (core.error) return Response.json({ ok: false, error: core.error.message }, { status: 500 });
  return Response.json({ ok: true, previews: core.data ?? [] });
}

/**
 * JSON after direct R2 upload:
 * { title, category, aspect?, featured?, videoUrl?, videoKey?, thumbnailUrl?, thumbnailKey? }
 */
export async function POST(request: Request) {
  const auth = await requireAdminSession("media_previews");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  if (!hasServiceRoleKey()) {
    return Response.json(
      {
        ok: false,
        error: "SUPABASE_SERVICE_ROLE_KEY missing — cannot write video_previews (RLS is read-only for clients).",
      },
      { status: 503 },
    );
  }
  const admin = createServiceRoleClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as {
    title?: string;
    category?: string;
    aspect?: string;
    featured?: boolean;
    videoUrl?: string;
    videoKey?: string;
    thumbnailUrl?: string;
    thumbnailKey?: string;
    caseFormat?: string;
    caseDeliverables?: string;
    caseTurnaround?: string;
    caseResult?: string;
    ogTitle?: string;
    ogDescription?: string;
    ogImageUrl?: string;
  } | null;

  const title = String(body?.title ?? "").trim();
  const categoryRaw = String(body?.category ?? "clip").trim();
  const aspectRaw = String(body?.aspect ?? "").trim();
  const featured = body?.featured !== false;
  const videoKey = String(body?.videoKey ?? "").trim();
  const thumbKey = String(body?.thumbnailKey ?? "").trim();

  if (title.length < 2) return Response.json({ ok: false, error: "Title required." }, { status: 400 });
  if (!isVideoPreviewCategory(categoryRaw)) {
    return Response.json({ ok: false, error: "Invalid category." }, { status: 400 });
  }

  const aspect = isVideoAspect(aspectRaw) ? aspectRaw : defaultAspectForCategory(categoryRaw);

  let videoUrl = String(body?.videoUrl ?? "").trim();
  if (videoKey) videoUrl = videoUrl || publicUrlForKey(videoKey) || `r2://${videoKey}`;
  if (!videoUrl) {
    return Response.json(
      {
        ok: false,
        error:
          "Provide videoKey (from R2 presign upload) or videoUrl. External URLs are allowed without an R2 key.",
      },
      { status: 400 },
    );
  }

  let thumbnailUrl = String(body?.thumbnailUrl ?? "").trim() || null;
  if (thumbKey) thumbnailUrl = thumbnailUrl || publicUrlForKey(thumbKey) || `r2://${thumbKey}`;

  const trimOrNull = (value: unknown) => {
    const text = typeof value === "string" ? value.trim() : "";
    return text || null;
  };

  const { data, error } = await admin
    .from("video_previews")
    .insert({
      title,
      category: categoryRaw,
      aspect_ratio: aspect,
      video_url: videoUrl,
      thumbnail_url: thumbnailUrl,
      r2_key: videoKey || null,
      is_featured: featured,
      sort_order: Math.floor(Date.now() / 1000),
      case_format: trimOrNull(body?.caseFormat),
      case_deliverables: trimOrNull(body?.caseDeliverables),
      case_turnaround: trimOrNull(body?.caseTurnaround),
      case_result: trimOrNull(body?.caseResult),
      og_title: trimOrNull(body?.ogTitle),
      og_description: trimOrNull(body?.ogDescription),
      og_image_url: trimOrNull(body?.ogImageUrl) || thumbnailUrl,
    })
    .select(
      "id,title,category,aspect_ratio,video_url,thumbnail_url,is_featured,sort_order,created_at,case_format,case_deliverables,case_turnaround,case_result,og_title,og_description,og_image_url",
    )
    .single();

  if (error) {
    return Response.json({ ok: false, error: `Supabase video_previews insert: ${error.message}` }, { status: 500 });
  }
  revalidateStorefront();
  return Response.json({ ok: true, preview: data });
}
