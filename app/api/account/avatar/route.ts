import { uploadToR2 } from "@/lib/r2";
import { updateProfileRow } from "@/lib/supabase/studio";
import { createClientOrNull } from "@/utils/supabase/server";

const MAX_BYTES = 2.5 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export async function POST(request: Request) {
  const supabase = await createClientOrNull();
  if (!supabase) {
    return Response.json({ ok: false, error: "Auth is not configured." }, { status: 503 });
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) {
    return Response.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("avatar");
  if (!(file instanceof File) || file.size === 0) {
    return Response.json({ ok: false, error: "Choose an image to upload." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ ok: false, error: "Avatar must be under 2.5 MB." }, { status: 400 });
  }
  const type = (file.type || "").toLowerCase();
  if (!ALLOWED.has(type)) {
    return Response.json({ ok: false, error: "Use a JPG, PNG, WEBP, or GIF." }, { status: 400 });
  }

  const uploaded = await uploadToR2(file, "avatars");
  if (!uploaded.ok) {
    return Response.json({ ok: false, error: uploaded.error || "Upload failed." }, { status: 502 });
  }
  if (!uploaded.url) {
    return Response.json(
      {
        ok: false,
        error: "Avatar storage is not fully configured (missing public R2 URL).",
        stubbed: uploaded.stubbed,
      },
      { status: 503 },
    );
  }

  try {
    const profile = await updateProfileRow(supabase, user.id, { avatar_url: uploaded.url });
    return Response.json({
      ok: true,
      url: uploaded.url,
      avatarUrl: profile.avatarUrl,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not save avatar.";
    return Response.json({ ok: false, error: message, url: uploaded.url }, { status: 500 });
  }
}
