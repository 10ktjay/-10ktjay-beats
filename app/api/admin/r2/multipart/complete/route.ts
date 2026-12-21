import { adminFolderFromKey, authorizeAdminR2Folder } from "@/lib/r2-presign";
import { completeMultipartUpload, isR2Configured } from "@/lib/r2";

/**
 * Owner/admin: finalize multipart upload.
 * Body: { key, uploadId, parts: [{ partNumber, etag }], folder? }
 */
export async function POST(request: Request) {
  if (!isR2Configured()) {
    return Response.json({ ok: false, error: "R2 is not configured." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as {
    key?: string;
    uploadId?: string;
    folder?: string;
    parts?: { partNumber?: number; etag?: string; ETag?: string; PartNumber?: number }[];
  } | null;

  const key = String(body?.key ?? "").trim();
  const uploadId = String(body?.uploadId ?? "").trim();
  const folder = adminFolderFromKey(key);

  if (!key || !uploadId) {
    return Response.json({ ok: false, error: "key and uploadId are required." }, { status: 400 });
  }
  if (!folder) {
    return Response.json({ ok: false, error: "Key must start with an admin upload folder." }, { status: 400 });
  }
  if (body?.folder && body.folder.trim() !== folder) {
    return Response.json({ ok: false, error: "Folder does not match the object key." }, { status: 400 });
  }

  const auth = await authorizeAdminR2Folder(folder);
  if (!auth.ok) {
    return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const parts = (body?.parts ?? []).map((p) => ({
    partNumber: Number(p.partNumber ?? p.PartNumber ?? 0),
    etag: String(p.etag ?? p.ETag ?? ""),
  }));

  const done = await completeMultipartUpload({ key, uploadId, parts });
  if (!done.ok) {
    return Response.json({ ok: false, error: `[multipart:complete] ${done.error}` }, { status: 502 });
  }

  return Response.json({
    ok: true,
    key: done.key,
    publicUrl: done.publicUrl,
  });
}
