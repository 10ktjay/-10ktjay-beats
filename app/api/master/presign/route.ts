import { classifyInstantMasterFile } from "@/lib/instant-master";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createPresignedPutUpload, isR2Configured } from "@/lib/r2";

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "master-presign", 12, 10 * 60 * 1000);
  if (limited) return limited;

  if (!isR2Configured()) {
    return Response.json({ ok: false, error: "Upload storage is not configured." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as {
    filename?: unknown;
    contentType?: unknown;
    size?: unknown;
    company?: unknown;
  } | null;

  if (typeof body?.company === "string" && body.company.trim()) {
    return Response.json({ ok: false, error: "Could not start upload." }, { status: 400 });
  }

  const filename = typeof body?.filename === "string" ? body.filename.trim() : "";
  const contentType = typeof body?.contentType === "string" ? body.contentType.trim() : "";
  const size = typeof body?.size === "number" ? body.size : Number(body?.size);
  const classified = classifyInstantMasterFile({ name: filename, type: contentType, size });
  if (!classified.ok) {
    return Response.json({ ok: false, error: classified.error }, { status: 400 });
  }

  const signed = await createPresignedPutUpload({
    folder: "masters",
    filename: filename || "mix.wav",
    contentType: classified.contentType,
    contentLength: size,
  });
  if (!signed.ok) {
    return Response.json({ ok: false, error: signed.error }, { status: 502 });
  }

  return Response.json({
    ok: true,
    uploadUrl: signed.uploadUrl,
    key: signed.key,
    contentType: signed.contentType,
    expiresIn: 600,
  });
}
