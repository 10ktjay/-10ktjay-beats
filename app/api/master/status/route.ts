import {
  getInstantMasterJob,
  processInstantMasterJob,
  signedMasterUrls,
} from "@/lib/instant-master-jobs";
import { enforceRateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

export async function GET(request: Request) {
  const limited = enforceRateLimit(request, "master-status", 40, 10 * 60 * 1000);
  if (limited) return limited;

  const url = new URL(request.url);
  const jobId = url.searchParams.get("jobId")?.trim() || "";
  if (!jobId) return Response.json({ ok: false, error: "Missing job id." }, { status: 400 });

  let job = await getInstantMasterJob(jobId);
  if (!job) return Response.json({ ok: false, error: "Mastering job not found." }, { status: 404 });

  if (job.status === "paid" || job.status === "processing") {
    job = (await processInstantMasterJob(job.id, { wait: true })) ?? job;
  }

  const urls = job.status === "ready" || job.status === "paid" || job.status === "processing"
    ? await signedMasterUrls(job)
    : { rawUrl: null, masterUrl: null };

  return Response.json({
    ok: true,
    jobId: job.id,
    status: job.status,
    kind: job.kind,
    error: job.error,
    downloadUrl: urls.masterUrl,
    rawUrl: urls.rawUrl,
    masterUrl: urls.masterUrl,
    filename: job.source_filename,
  });
}
