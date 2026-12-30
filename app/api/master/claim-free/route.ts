import { isEmail, money } from "@/lib/format";
import { addonPrice } from "@/lib/studio/config";
import { loadStudioConfig } from "@/lib/studio/server-config";
import {
  countRecentIpClaims,
  createInstantMasterJob,
  getInstantMasterJob,
  markFreeClaim,
  processInstantMasterJob,
  readFreeMasterClaim,
  signedMasterUrls,
  updateInstantMasterJob,
} from "@/lib/instant-master-jobs";
import { isMasterObjectKey, normalizeEmail } from "@/lib/instant-master";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

const already = (price: number) =>
  `This email already used its 1 free Instant AI Master. You can buy a ${money(price)} Instant AI Master or book human studio services.`;

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "master-free", 6, 60 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as {
    email?: unknown;
    jobId?: unknown;
    key?: unknown;
    filename?: unknown;
    contentType?: unknown;
    size?: unknown;
    company?: unknown;
  } | null;

  if (typeof body?.company === "string" && body.company.trim()) {
    return Response.json({ ok: false, error: "Could not claim the free master." }, { status: 400 });
  }

  const email = typeof body?.email === "string" ? normalizeEmail(body.email) : "";
  if (!isEmail(email)) {
    return Response.json({ ok: false, error: "Enter the newsletter email that unlocked the free master." }, { status: 400 });
  }

  const offer = (await loadStudioConfig()).addons["ai-master"];
  if (!offer.visible) return Response.json({ ok: false, error: "Instant AI Master is unavailable right now." }, { status: 409 });
  const price = addonPrice(offer);

  const ip = clientIp(request);
  if ((await countRecentIpClaims(ip)) >= 3) {
    return Response.json(
      { ok: false, error: `Too many free masters from this network today. Try the ${money(price)} Instant AI Master or Book Me.` },
      { status: 429 },
    );
  }

  const existing = await readFreeMasterClaim(email);
  if (!existing) {
    return Response.json(
      {
        ok: false,
        error: "Join the newsletter to unlock 1 free Instant AI Master for this email.",
      },
      { status: 403 },
    );
  }
  if (existing.status !== "granted" && existing.status !== "failed") {
    return Response.json(
      {
        ok: false,
        alreadyClaimed: true,
        error: already(price),
        jobId: existing.job_id,
      },
      { status: 409 },
    );
  }

  let jobId = typeof body?.jobId === "string" ? body.jobId.trim() : "";
  if (!jobId) {
    const key = typeof body?.key === "string" ? body.key.trim() : "";
    const filename = typeof body?.filename === "string" ? body.filename.trim() : "mix.wav";
    const contentType = typeof body?.contentType === "string" ? body.contentType : "audio/wav";
    const size = typeof body?.size === "number" ? body.size : Number(body?.size);
    if (!isMasterObjectKey(key)) {
      return Response.json({ ok: false, error: "Upload a mix before claiming the free master." }, { status: 400 });
    }
    const created = await createInstantMasterJob({
      kind: "free",
      sourceKey: key,
      filename,
      contentType,
      bytes: size,
      email,
      ip,
    });
    if (!created.ok) return Response.json({ ok: false, error: created.error }, { status: created.status });
    jobId = created.job.id;
  }

  const job = await getInstantMasterJob(jobId);
  if (!job) return Response.json({ ok: false, error: "Mastering job not found." }, { status: 404 });

  await markFreeClaim(email, {
    status: "claimed",
    claimed_at: new Date().toISOString(),
    source_r2_key: job.source_r2_key,
    job_id: job.id,
    ip_hash: job.ip_hash,
  });
  await updateInstantMasterJob(job.id, { kind: "free", status: "paid", email, paid_at: new Date().toISOString() });

  const processed = await processInstantMasterJob(job.id, { wait: true });
  if (!processed) {
    return Response.json({ ok: false, error: "Could not start the free master." }, { status: 500 });
  }
  if (processed.status === "failed") {
    return Response.json({ ok: false, error: processed.error || "Free master failed.", jobId: processed.id }, { status: 502 });
  }

  const urls = processed.status === "ready" ? await signedMasterUrls(processed) : { rawUrl: null, masterUrl: null };
  return Response.json({
    ok: true,
    jobId: processed.id,
    status: processed.status,
    downloadUrl: urls.masterUrl,
    rawUrl: urls.rawUrl,
    masterUrl: urls.masterUrl,
    message:
      processed.status === "ready"
        ? "Your free Instant AI Master is ready."
        : "Free master started. Keep this page open while it finishes.",
  });
}
