import { requireAdminSession, requireMasterOwnerSession } from "@/lib/auth/require-admin";
import { canAccessAdminTab, isOwnerAccount } from "@/lib/auth/permissions";
import { createPresignedPutUpload, isR2Configured, type R2Folder } from "@/lib/r2";

const FOLDERS = new Set<R2Folder>([
  "beats",
  "packs",
  "vault",
  "covers",
  "videos",
  "ab-demos",
  "avatars",
  "misc",
]);

const MAX_BYTES: Record<string, number> = {
  videos: 250 * 1024 * 1024,
  "ab-demos": 80 * 1024 * 1024,
  beats: 80 * 1024 * 1024,
  packs: 120 * 1024 * 1024,
  vault: 120 * 1024 * 1024,
  covers: 8 * 1024 * 1024,
  avatars: 3 * 1024 * 1024,
  misc: 80 * 1024 * 1024,
};

export async function POST(request: Request) {
  const ownerAuth = await requireMasterOwnerSession();
  let profile = ownerAuth.ok ? ownerAuth.profile : null;
  if (!ownerAuth.ok) {
    const auth = await requireAdminSession();
    if (!auth.ok) {
      return Response.json({ ok: false, error: auth.error }, { status: auth.status });
    }
    profile = auth.profile;
    const access = { email: profile.email, permissions: profile.permissions };
    const allowed =
      isOwnerAccount({ email: profile.email, role: profile.role }) ||
      canAccessAdminTab(access, "uploads") ||
      canAccessAdminTab(access, "submissions");
    if (!allowed) {
      return Response.json({ ok: false, error: "Missing upload permission." }, { status: 403 });
    }
  }

  if (!isR2Configured()) {
    return Response.json(
      {
        ok: false,
        error:
          "R2 is not configured on the server. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME (or R2_BUCKET), optional R2_ENDPOINT, and NEXT_PUBLIC_R2_PUBLIC_URL (or R2_PUBLIC_URL).",
      },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    folder?: string;
    filename?: string;
    contentType?: string;
    size?: number;
  } | null;

  const folder = (body?.folder ?? "").trim() as R2Folder;
  const filename = (body?.filename ?? "upload.bin").trim() || "upload.bin";
  const contentType = (body?.contentType ?? "application/octet-stream").trim();
  const size = typeof body?.size === "number" ? body.size : 0;

  if (!FOLDERS.has(folder)) {
    return Response.json({ ok: false, error: `Invalid R2 folder: ${folder || "(empty)"}` }, { status: 400 });
  }

  const max = MAX_BYTES[folder] ?? MAX_BYTES.misc;
  if (size > max) {
    return Response.json(
      {
        ok: false,
        error: `File too large (${Math.round(size / (1024 * 1024))}MB). Max for ${folder} is ${Math.round(max / (1024 * 1024))}MB.`,
      },
      { status: 413 },
    );
  }

  const signed = await createPresignedPutUpload({ folder, filename, contentType });
  if (!signed.ok) {
    return Response.json({ ok: false, error: signed.error }, { status: 502 });
  }

  return Response.json({
    ok: true,
    uploadUrl: signed.uploadUrl,
    key: signed.key,
    publicUrl: signed.publicUrl,
    contentType: signed.contentType,
    expiresIn: 600,
  });
}
