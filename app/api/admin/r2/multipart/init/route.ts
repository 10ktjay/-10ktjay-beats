import {
  ADMIN_R2_FOLDERS,
  authorizeAdminR2Folder,
  R2_PRESIGN_MAX_BYTES,
} from "@/lib/r2-presign";
import {
  initiateMultipartUpload,
  isR2Configured,
  R2_MULTIPART_PART_SIZE_BYTES,
  type R2Folder,
} from "@/lib/r2";

/**
 * Owner/admin: start an R2 multipart upload for large files (>= ~100 MB).
 * Body: { folder, filename, contentType, size }
 */
export async function POST(request: Request) {
  if (!isR2Configured()) {
    return Response.json(
      {
        ok: false,
        error:
          "R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME (or R2_BUCKET), and NEXT_PUBLIC_R2_PUBLIC_URL (or R2_PUBLIC_URL).",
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

  if (!ADMIN_R2_FOLDERS.has(folder)) {
    return Response.json({ ok: false, error: `Invalid admin R2 folder: ${folder || "(empty)"}` }, { status: 400 });
  }

  const auth = await authorizeAdminR2Folder(folder);
  if (!auth.ok) {
    return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  if (!size || size < 1) {
    return Response.json({ ok: false, error: "size (bytes) is required." }, { status: 400 });
  }

  const max = R2_PRESIGN_MAX_BYTES[folder] ?? R2_PRESIGN_MAX_BYTES.misc;
  if (size > max) {
    return Response.json(
      {
        ok: false,
        error: `File too large (${Math.round(size / (1024 * 1024))}MB). Max for ${folder} is ${Math.round(max / (1024 * 1024))}MB.`,
      },
      { status: 413 },
    );
  }

  const started = await initiateMultipartUpload({
    folder,
    filename,
    contentType,
    size,
    partSize: R2_MULTIPART_PART_SIZE_BYTES,
  });
  if (!started.ok) {
    return Response.json({ ok: false, error: `[multipart:init] ${started.error}` }, { status: 502 });
  }

  return Response.json({
    ok: true,
    key: started.key,
    uploadId: started.uploadId,
    publicUrl: started.publicUrl,
    contentType: started.contentType,
    partSize: started.partSize,
    partCount: started.partCount,
  });
}
