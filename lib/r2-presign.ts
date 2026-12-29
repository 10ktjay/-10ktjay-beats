import { requireAdminSession, requireMasterOwnerSession, requireUserNotBanned } from "@/lib/auth/require-admin";
import { hasPermission, isOwnerAccount, type PermissionKey } from "@/lib/auth/permissions";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createPresignedPutUpload, isR2Configured, type R2Folder } from "@/lib/r2";
import { classifySafeUpload } from "@/lib/safe-upload";
import { createClientOrNull } from "@/utils/supabase/server";

export const R2_PRESIGN_FOLDERS = new Set<R2Folder>([
  "bookings",
  "reactions",
  "beats",
  "packs",
  "vault",
  "covers",
  "videos",
  "clips",
  "previews",
  "ab-demos",
  "avatars",
  "misc",
  "newsletter",
]);

/** Admin folders allow multi‑GB packs/videos via multipart; public caps stay tighter. */
export const R2_PRESIGN_MAX_BYTES: Record<R2Folder, number> = {
  videos: 2 * 1024 * 1024 * 1024,
  clips: 2 * 1024 * 1024 * 1024,
  previews: 80 * 1024 * 1024,
  "ab-demos": 500 * 1024 * 1024,
  beats: 500 * 1024 * 1024,
  packs: 2 * 1024 * 1024 * 1024,
  vault: 2 * 1024 * 1024 * 1024,
  covers: 8 * 1024 * 1024,
  avatars: 3 * 1024 * 1024,
  bookings: 2 * 1024 * 1024 * 1024,
  reactions: 80 * 1024 * 1024,
  misc: 80 * 1024 * 1024,
  newsletter: 2 * 1024 * 1024 * 1024,
  masters: 80 * 1024 * 1024,
};

export const ADMIN_R2_FOLDERS = new Set<R2Folder>([
  "beats",
  "packs",
  "vault",
  "covers",
  "videos",
  "clips",
  "previews",
  "ab-demos",
  "newsletter",
]);

const ADMIN_FOLDERS = ADMIN_R2_FOLDERS;

const PUBLIC_FOLDERS = new Set<R2Folder>(["bookings", "reactions", "misc"]);

async function requireSignedInUser() {
  const supabase = await createClientOrNull();
  if (!supabase) {
    return { ok: false as const, status: 503, error: "Auth is not configured." };
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false as const, status: 401, error: "Sign in required." };
  }
  return { ok: true as const, user };
}

/** Folder prefix is the only authority. A client `folder` hint cannot widen the key. */
export function adminFolderFromKey(key: string): R2Folder | null {
  const folder = key.replace(/^\/+/, "").split("/")[0] as R2Folder;
  if (!ADMIN_R2_FOLDERS.has(folder)) return null;
  return folder;
}

/** Edit permission that may write this admin prefix. View and moderation do not upload. */
export function adminFolderPermission(folder: R2Folder): PermissionKey | null {
  switch (folder) {
    case "beats":
    case "packs":
    case "vault":
    case "covers":
    case "previews":
      return "beats_edit";
    case "videos":
    case "clips":
    case "ab-demos":
      return "media_previews";
    case "newsletter":
      return "newsletter";
    default:
      return null;
  }
}

/** Owner/admin gate for Upload Center + Media Previews folders. */
export async function authorizeAdminR2Folder(
  folder: R2Folder,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const required = adminFolderPermission(folder);
  if (!required || !ADMIN_FOLDERS.has(folder)) {
    return { ok: false, status: 400, error: `Folder ${folder} is not an admin upload folder.` };
  }
  const ownerAuth = await requireMasterOwnerSession();
  if (ownerAuth.ok) return { ok: true };

  const auth = await requireAdminSession(required);
  if (!auth.ok) return { ok: false, status: auth.status, error: auth.error };
  const access = { role: auth.profile.role, permissions: auth.profile.permissions };
  if (!isOwnerAccount(access) && !hasPermission(access, required)) {
    return { ok: false, status: 403, error: "Missing upload permission." };
  }
  return { ok: true };
}

async function authorizeFolder(folder: R2Folder): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (ADMIN_FOLDERS.has(folder)) {
    return authorizeAdminR2Folder(folder);
  }

  // Book Me is a public desk: guests may presign stems/footage. Rate limit still applies.
  if (folder === "bookings") {
    const banned = await requireUserNotBanned();
    if (!banned.ok) return { ok: false, status: banned.status, error: banned.error };
    return { ok: true };
  }

  if (folder === "avatars" || PUBLIC_FOLDERS.has(folder)) {
    const auth = await requireSignedInUser();
    if (!auth.ok) return auth;
    const banned = await requireUserNotBanned();
    if (!banned.ok) return { ok: false, status: banned.status, error: banned.error };
    return { ok: true };
  }

  return { ok: false, status: 400, error: `Invalid R2 folder: ${folder}` };
}

function validatePublicFile(folder: R2Folder, filename: string, contentType: string) {
  if (folder === "avatars") {
    const allowed = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
    const type = contentType.toLowerCase();
    if (!allowed.has(type)) {
      return "Avatar must be JPG, PNG, WEBP, or GIF.";
    }
    return null;
  }

  if (folder === "bookings") {
    // Book Me files: ZIP/stems/WAV/video. Direct-to-R2 only — no HTML/scripts/executables.
    const ext = filename.includes(".") ? `.${filename.split(".").pop()!.toLowerCase()}` : "";
    const mime = contentType.toLowerCase();
    const archiveExt = new Set([".zip", ".rar", ".7z"]);
    const archiveMime = new Set([
      "application/zip",
      "application/x-zip-compressed",
      "application/x-rar-compressed",
      "application/vnd.rar",
      "application/x-7z-compressed",
      "application/octet-stream",
    ]);
    if (archiveExt.has(ext) && (!mime || archiveMime.has(mime))) {
      return null;
    }
    const extraAudio = new Set([".wav", ".aiff", ".aif", ".flac"]);
    if (extraAudio.has(ext) && (!mime || mime.startsWith("audio/") || mime === "application/octet-stream")) {
      return null;
    }
    const safe = classifySafeUpload({ name: filename, type: contentType });
    if (!safe.ok || (safe.kind !== "audio" && safe.kind !== "video")) {
      return "Book Me files must be ZIP/RAR/7Z, stems or WAV, or video (.mp4 .mov .webm).";
    }
    return null;
  }

  if (folder === "reactions" || folder === "misc") {
    const safe = classifySafeUpload({ name: filename, type: contentType });
    if (!safe.ok) return safe.error;
  }

  return null;
}

/** Shared handler for /api/r2/presign and /api/admin/r2/presign. */
export async function handleR2PresignRequest(request: Request) {
  const limited = enforceRateLimit(request, "r2-presign", 30, 10 * 60 * 1000);
  if (limited) return limited;

  if (!isR2Configured()) {
    return Response.json(
      {
        ok: false,
        error:
          "R2 is not configured on the server. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME (or R2_BUCKET), and optional R2_ENDPOINT.",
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

  if (!R2_PRESIGN_FOLDERS.has(folder)) {
    return Response.json({ ok: false, error: `Invalid R2 folder: ${folder || "(empty)"}` }, { status: 400 });
  }

  const auth = await authorizeFolder(folder);
  if (!auth.ok) {
    return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const max = R2_PRESIGN_MAX_BYTES[folder] ?? R2_PRESIGN_MAX_BYTES.misc;
  if (!Number.isFinite(size) || size <= 0) {
    return Response.json({ ok: false, error: "Upload size is required." }, { status: 400 });
  }
  if (size > max) {
    return Response.json(
      {
        ok: false,
        error: `File too large (${Math.round(size / (1024 * 1024))}MB). Max for ${folder} is ${Math.round(max / (1024 * 1024))}MB.`,
      },
      { status: 413 },
    );
  }

  const fileError = validatePublicFile(folder, filename, contentType);
  if (fileError) {
    return Response.json({ ok: false, error: fileError }, { status: 400 });
  }

  const signed = await createPresignedPutUpload({
    folder,
    filename,
    contentType,
    contentLength: size,
    expiresIn: folder === "bookings" ? 60 * 60 : undefined,
  });
  if (!signed.ok) {
    return Response.json({ ok: false, error: `[presign] ${signed.error}` }, { status: 502 });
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
