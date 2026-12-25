import { classifyInstantMasterFile, isMasterObjectKey } from "@/lib/instant-master";
import { createInstantMasterJob } from "@/lib/instant-master-jobs";
import { isEmail } from "@/lib/format";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";
import { notifyUploadCopy } from "@/lib/upload-copy-email";

export const maxDuration = 60;

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "master-register", 12, 10 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as {
    key?: unknown;
    filename?: unknown;
    contentType?: unknown;
    size?: unknown;
    email?: unknown;
    kind?: unknown;
    company?: unknown;
  } | null;

  if (typeof body?.company === "string" && body.company.trim()) {
    return Response.json({ ok: false, error: "Could not save that upload." }, { status: 400 });
  }

  const key = typeof body?.key === "string" ? body.key.trim() : "";
  const filename = typeof body?.filename === "string" ? body.filename.trim() : "mix.wav";
  const contentType = typeof body?.contentType === "string" ? body.contentType.trim() : "";
  const size = typeof body?.size === "number" ? body.size : Number(body?.size);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const kind = body?.kind === "addon" || body?.kind === "free" ? body.kind : "paid";

  if (!isMasterObjectKey(key)) {
    return Response.json({ ok: false, error: "Upload key is invalid." }, { status: 400 });
  }
  const classified = classifyInstantMasterFile({ name: filename, type: contentType, size });
  if (!classified.ok) {
    return Response.json({ ok: false, error: classified.error }, { status: 400 });
  }
  if (email && !isEmail(email)) {
    return Response.json({ ok: false, error: "Enter a valid email." }, { status: 400 });
  }

  const created = await createInstantMasterJob({
    kind,
    sourceKey: key,
    filename,
    contentType: classified.contentType,
    bytes: size,
    email: email || undefined,
    ip: clientIp(request),
  });
  if (!created.ok) {
    return Response.json({ ok: false, error: created.error }, { status: created.status });
  }

  await notifyUploadCopy({
    kind: "Instant AI Master",
    subject: `Instant AI Master · ${filename}`,
    replyTo: email || undefined,
    files: [
      {
        key,
        name: filename,
        mime: classified.contentType,
        size,
      },
    ],
    lines: [
      `Email: ${email || "—"}`,
      `Kind: ${kind}`,
      `Filename: ${filename}`,
      `Job: ${created.job.id}`,
      `Status: ${created.job.status}`,
    ],
  });

  return Response.json({ ok: true, jobId: created.job.id, status: created.job.status });
}
