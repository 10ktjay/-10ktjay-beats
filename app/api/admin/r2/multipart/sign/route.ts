import { adminFolderFromKey, authorizeAdminR2Folder } from "@/lib/r2-presign";
import { isR2Configured, signMultipartPartUrls } from "@/lib/r2";

/**
 * Owner/admin: presign UploadPart URLs.
 * Body: { key, uploadId, partNumbers: number[], folder? }
 */
export async function POST(request: Request) {
  if (!isR2Configured()) {
    return Response.json({ ok: false, error: "R2 is not configured." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as {
    key?: string;
    uploadId?: string;
    partNumbers?: number[];
    folder?: string;
  } | null;

  const key = String(body?.key ?? "").trim();
  const uploadId = String(body?.uploadId ?? "").trim();
  const folder = adminFolderFromKey(key);
  const partNumbers = Array.isArray(body?.partNumbers) ? body!.partNumbers! : [];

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

  const signed = await signMultipartPartUrls({ key, uploadId, partNumbers });
  if (!signed.ok) {
    return Response.json({ ok: false, error: `[multipart:sign] ${signed.error}` }, { status: 502 });
  }

  return Response.json({ ok: true, parts: signed.parts });
}
