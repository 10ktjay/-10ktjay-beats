import { publicUrlForKey } from "@/lib/r2";
import { updateProfileRow } from "@/lib/supabase/studio";
import { createClientOrNull } from "@/utils/supabase/server";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

/**
 * JSON after direct R2 upload via /api/r2/presign (avatars):
 * { avatarKey, avatarUrl?, contentType? }
 */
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

  const body = (await request.json().catch(() => null)) as {
    avatarKey?: string;
    avatarUrl?: string;
    contentType?: string;
  } | null;

  const avatarKey = String(body?.avatarKey ?? "").trim();
  if (!avatarKey) {
    return Response.json(
      { ok: false, error: "avatarKey required — upload via /api/r2/presign first." },
      { status: 400 },
    );
  }
  if (!avatarKey.startsWith("avatars/")) {
    return Response.json({ ok: false, error: "avatarKey must be under avatars/." }, { status: 400 });
  }

  const contentType = String(body?.contentType ?? "").toLowerCase();
  if (contentType && !ALLOWED.has(contentType)) {
    return Response.json({ ok: false, error: "Use a JPG, PNG, WEBP, or GIF." }, { status: 400 });
  }

  const url = String(body?.avatarUrl ?? "").trim() || publicUrlForKey(avatarKey) || "";
  if (!url) {
    return Response.json(
      {
        ok: false,
        error:
          "[save] Avatar public URL missing. Set NEXT_PUBLIC_R2_PUBLIC_URL or R2_PUBLIC_URL on Vercel.",
      },
      { status: 503 },
    );
  }

  try {
    const profile = await updateProfileRow(supabase, user.id, { avatar_url: url });
    return Response.json({
      ok: true,
      url,
      avatarUrl: profile.avatarUrl,
      avatarKey,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not save avatar.";
    return Response.json({ ok: false, error: `[save] ${message}`, url }, { status: 500 });
  }
}
