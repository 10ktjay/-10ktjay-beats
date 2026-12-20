import { authorizeAdminR2Folder } from "@/lib/r2-presign";
import { abortMultipartUpload, isR2Configured, type R2Folder } from "@/lib/r2";

/**
 * Owner/admin: abort an in-progress multipart upload (cleans orphaned parts).
 * Body: { key, uploadId, folder? }
 */
export async function POST(request: Request) {
  if (!isR2Configured()) {
    return Response.json({ ok: false, error: "R2 is not configured." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as {
    key?: string;
    uploadId?: string;
    folder?: string;
  } | null;

  const key = String(body?.key ?? "").trim();
  const uploadId = String(body?.uploadId ?? "").trim();
  const folderHint = (body?.folder ?? key.split("/")[0] ?? "").trim() as R2Folder;

  if (!key || !uploadId) {
    return Response.json({ ok: false, error: "key and uploadId are required." }, { status: 400 });
  }

  const auth = await authorizeAdminR2Folder(folderHint);
  if (!auth.ok) {
    return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const aborted = await abortMultipartUpload({ key, uploadId });
  if (!aborted.ok) {
    return Response.json({ ok: false, error: `[multipart:abort] ${aborted.error}` }, { status: 502 });
  }

  return Response.json({ ok: true });
}
