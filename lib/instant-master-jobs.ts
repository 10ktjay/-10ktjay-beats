import { randomUUID } from "node:crypto";
import {
  getR2ObjectBuffer,
  getSignedR2Url,
  putR2Buffer,
  R2_SIGNED_DOWNLOAD_TTL_SECONDS,
} from "@/lib/r2";
import {
  hashEmail,
  hashIp,
  isMasterObjectKey,
  normalizeEmail,
  type FreeMasterClaimStatus,
  type InstantMasterJobStatus,
} from "@/lib/instant-master";
import {
  isOneClickMasteringConfigured,
  pollOneClickMaster,
  startOneClickMaster,
  waitForOneClickMaster,
} from "@/lib/oneclick-mastering";
import { sendEmail } from "@/lib/resend";
import { getConfiguredSiteUrl } from "@/lib/site-url";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";

export type InstantMasterJobRow = {
  id: string;
  kind: "paid" | "free" | "addon";
  status: InstantMasterJobStatus;
  email: string | null;
  email_hash: string | null;
  ip_hash: string | null;
  source_r2_key: string;
  source_filename: string | null;
  source_content_type: string | null;
  source_bytes: number | null;
  master_r2_key: string | null;
  provider_job_id: string | null;
  stripe_session_id: string | null;
  stripe_payment_intent: string | null;
  error: string | null;
};

function db(): SupabaseClient | null {
  return createServiceRoleClient() ?? createAdminClient();
}

function missingRelation(message: string | undefined) {
  return Boolean(message && /does not exist|schema cache|relation/i.test(message));
}

export async function createInstantMasterJob(input: {
  kind: InstantMasterJobRow["kind"];
  sourceKey: string;
  filename: string;
  contentType: string;
  bytes: number;
  email?: string;
  ip?: string;
}): Promise<{ ok: true; job: InstantMasterJobRow } | { ok: false; error: string; status: number }> {
  const admin = db();
  if (!admin) return { ok: false, error: "Mastering storage is not configured.", status: 503 };
  if (!isMasterObjectKey(input.sourceKey)) {
    return { ok: false, error: "Upload key is invalid.", status: 400 };
  }
  const email = input.email ? normalizeEmail(input.email) : "";
  const { data, error } = await admin
    .from("instant_master_jobs")
    .insert({
      kind: input.kind,
      status: "uploaded",
      email: email || null,
      email_hash: email ? hashEmail(email) : null,
      ip_hash: input.ip ? hashIp(input.ip) : null,
      source_r2_key: input.sourceKey,
      source_filename: input.filename.slice(0, 180),
      source_content_type: input.contentType,
      source_bytes: input.bytes,
    })
    .select(
      "id,kind,status,email,email_hash,ip_hash,source_r2_key,source_filename,source_content_type,source_bytes,master_r2_key,provider_job_id,stripe_session_id,stripe_payment_intent,error",
    )
    .maybeSingle();
  if (error || !data) {
    if (missingRelation(error?.message)) {
      return { ok: false, error: "Instant AI Master tables are not pasted yet.", status: 503 };
    }
    return { ok: false, error: error?.message || "Could not save the mastering job.", status: 500 };
  }
  return { ok: true, job: data as InstantMasterJobRow };
}

export async function getInstantMasterJob(id: string) {
  const admin = db();
  if (!admin || !id) return null;
  const { data, error } = await admin
    .from("instant_master_jobs")
    .select(
      "id,kind,status,email,email_hash,ip_hash,source_r2_key,source_filename,source_content_type,source_bytes,master_r2_key,provider_job_id,stripe_session_id,stripe_payment_intent,error",
    )
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  return data as InstantMasterJobRow;
}

export async function updateInstantMasterJob(id: string, patch: Record<string, unknown>) {
  const admin = db();
  if (!admin) return false;
  const { error } = await admin
    .from("instant_master_jobs")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) {
    console.error("[instant-master:update]", error.message);
    return false;
  }
  return true;
}

export async function findJobByStripeSession(sessionId: string) {
  const admin = db();
  if (!admin || !sessionId) return null;
  const { data } = await admin
    .from("instant_master_jobs")
    .select(
      "id,kind,status,email,email_hash,ip_hash,source_r2_key,source_filename,source_content_type,source_bytes,master_r2_key,provider_job_id,stripe_session_id,stripe_payment_intent,error",
    )
    .eq("stripe_session_id", sessionId)
    .maybeSingle();
  return (data as InstantMasterJobRow | null) ?? null;
}

export async function findJobByPaymentIntent(paymentIntent: string) {
  const admin = db();
  if (!admin || !paymentIntent) return null;
  const { data } = await admin
    .from("instant_master_jobs")
    .select(
      "id,kind,status,email,email_hash,ip_hash,source_r2_key,source_filename,source_content_type,source_bytes,master_r2_key,provider_job_id,stripe_session_id,stripe_payment_intent,error",
    )
    .eq("stripe_payment_intent", paymentIntent)
    .maybeSingle();
  return (data as InstantMasterJobRow | null) ?? null;
}

export async function grantFreeMasterCredit(input: { email: string; ip?: string }) {
  const admin = db();
  if (!admin) return { ok: false as const, error: "Claims storage is not configured." };
  const email = normalizeEmail(input.email);
  const emailHash = hashEmail(email);
  const { data: existing, error: readError } = await admin
    .from("free_master_claims")
    .select("id,status")
    .eq("email_hash", emailHash)
    .maybeSingle();
  if (readError && missingRelation(readError.message)) {
    return { ok: false as const, error: "Instant AI Master tables are not pasted yet." };
  }
  if (existing?.id) {
    const claimed = existing.status !== "granted";
    return { ok: true as const, alreadyClaimed: claimed, status: existing.status as FreeMasterClaimStatus };
  }
  const { error } = await admin.from("free_master_claims").insert({
    email,
    email_hash: emailHash,
    ip_hash: input.ip ? hashIp(input.ip) : null,
    status: "granted",
  });
  if (error) {
    if (/duplicate|unique/i.test(error.message)) {
      return { ok: true as const, alreadyClaimed: false, status: "granted" as const };
    }
    return { ok: false as const, error: error.message };
  }
  return { ok: true as const, alreadyClaimed: false, status: "granted" as const };
}

export async function readFreeMasterClaim(email: string) {
  const admin = db();
  if (!admin) return null;
  const { data } = await admin
    .from("free_master_claims")
    .select("id,email,email_hash,ip_hash,status,source_r2_key,master_r2_key,job_id,granted_at,claimed_at,completed_at")
    .eq("email_hash", hashEmail(email))
    .maybeSingle();
  return data as
    | {
        id: string;
        status: FreeMasterClaimStatus;
        job_id: string | null;
        source_r2_key: string | null;
        master_r2_key: string | null;
      }
    | null;
}

export async function countRecentIpClaims(ip: string, windowMs = 24 * 60 * 60 * 1000) {
  const admin = db();
  if (!admin) return 0;
  const since = new Date(Date.now() - windowMs).toISOString();
  const { count } = await admin
    .from("free_master_claims")
    .select("id", { count: "exact", head: true })
    .eq("ip_hash", hashIp(ip))
    .neq("status", "granted")
    .gte("claimed_at", since);
  return count ?? 0;
}

export async function markFreeClaim(email: string, patch: Record<string, unknown>) {
  const admin = db();
  if (!admin) return false;
  const { error } = await admin
    .from("free_master_claims")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("email_hash", hashEmail(email));
  return !error;
}

async function saveMasteredFile(job: InstantMasterJobRow, downloadUrl: string) {
  const response = await fetch(downloadUrl);
  if (!response.ok) {
    throw new Error(`Could not download mastered file (${response.status}).`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  const ext = (job.source_filename || "master.wav").toLowerCase().endsWith(".mp3") ? "mp3" : "wav";
  const contentType = ext === "mp3" ? "audio/mpeg" : "audio/wav";
  const key = `masters/${new Date().toISOString().slice(0, 10)}/${job.id}-mastered-${randomUUID()}.${ext}`;
  const saved = await putR2Buffer({ key, body: bytes, contentType });
  if (!saved.ok) throw new Error(saved.error);
  return key;
}

async function emailMasterReady(job: InstantMasterJobRow, downloadUrl: string) {
  if (!job.email) return;
  const siteUrl = getConfiguredSiteUrl();
  await sendEmail({
    to: job.email,
    subject: "Your Instant AI Master is ready",
    text: [
      "Your automated Instant AI Master is ready.",
      "",
      "This is a loudness pass that complements human studio mixing and mastering — it is not a replacement for Book Me services.",
      "",
      `Download: ${downloadUrl}`,
      `A/B preview: ${siteUrl}/book?masterJob=${job.id}`,
      "",
      "The download link expires in 7 days. Keep a local copy.",
      "",
      "— 10K UNDERGROUNDMIX",
    ].join("\n"),
    idempotencyKey: `instant-master-ready-${job.id}`,
  }).catch((err) => console.error("[instant-master:email]", err instanceof Error ? err.message : err));
}

export async function processInstantMasterJob(
  jobId: string,
  options?: { wait?: boolean },
): Promise<InstantMasterJobRow | null> {
  const job = await getInstantMasterJob(jobId);
  if (!job) return null;
  if (job.status === "ready" && job.master_r2_key) return job;
  if (job.status !== "paid" && job.status !== "processing" && job.kind !== "free") {
    return job;
  }

  await updateInstantMasterJob(job.id, { status: "processing", error: null });

  try {
    if (!isOneClickMasteringConfigured()) {
      throw new Error("Instant AI Master is not configured on the server.");
    }

    let providerId = job.provider_job_id;
    if (!providerId) {
      const source = await getR2ObjectBuffer(job.source_r2_key);
      if (!source) throw new Error("Source upload is missing from storage.");
      const started = await startOneClickMaster({
        bytes: source.buffer,
        fileName: job.source_filename || "mix.wav",
        contentType: job.source_content_type || source.contentType || "application/octet-stream",
        idempotencyKey: job.id,
      });
      if (!started.ok) throw new Error(started.error);
      providerId = started.master.id;
      await updateInstantMasterJob(job.id, { provider_job_id: providerId, status: "processing" });
      if (started.master.status === "done" && started.master.downloadUrl) {
        const masterKey = await saveMasteredFile(job, started.master.downloadUrl);
        await updateInstantMasterJob(job.id, {
          status: "ready",
          master_r2_key: masterKey,
          completed_at: new Date().toISOString(),
          error: null,
        });
        const signed = (await getSignedR2Url(masterKey, R2_SIGNED_DOWNLOAD_TTL_SECONDS)) || "";
        if (signed) await emailMasterReady({ ...job, master_r2_key: masterKey }, signed);
        if (job.kind === "free" && job.email) {
          await markFreeClaim(job.email, {
            status: "ready",
            master_r2_key: masterKey,
            completed_at: new Date().toISOString(),
          });
        }
        return getInstantMasterJob(job.id);
      }
    }

    const polled =
      options?.wait === false
        ? await pollOneClickMaster(providerId)
        : await waitForOneClickMaster(providerId, { timeoutMs: 48_000 });

    if (!polled.ok) {
      if (/still processing/i.test(polled.error)) {
        return getInstantMasterJob(job.id);
      }
      throw new Error(polled.error);
    }
    if (polled.master.status !== "done" || !polled.master.downloadUrl) {
      return getInstantMasterJob(job.id);
    }

    const masterKey = await saveMasteredFile(job, polled.master.downloadUrl);
    await updateInstantMasterJob(job.id, {
      status: "ready",
      master_r2_key: masterKey,
      completed_at: new Date().toISOString(),
      error: null,
    });
    const signed = (await getSignedR2Url(masterKey, R2_SIGNED_DOWNLOAD_TTL_SECONDS)) || "";
    if (signed) await emailMasterReady({ ...job, master_r2_key: masterKey }, signed);
    if (job.kind === "free" && job.email) {
      await markFreeClaim(job.email, {
        status: "ready",
        master_r2_key: masterKey,
        completed_at: new Date().toISOString(),
      });
    }
    return getInstantMasterJob(job.id);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Mastering failed.";
    await updateInstantMasterJob(job.id, { status: "failed", error: message });
    if (job.kind === "free" && job.email) {
      await markFreeClaim(job.email, { status: "failed" });
    }
    return getInstantMasterJob(job.id);
  }
}

export async function fulfillPaidInstantMaster(input: {
  jobId?: string;
  sessionId?: string;
  paymentIntent?: string;
  email?: string;
}) {
  let job =
    (input.jobId ? await getInstantMasterJob(input.jobId) : null) ||
    (input.sessionId ? await findJobByStripeSession(input.sessionId) : null) ||
    (input.paymentIntent ? await findJobByPaymentIntent(input.paymentIntent) : null);
  if (!job) return null;
  if (job.status === "ready") return job;
  await updateInstantMasterJob(job.id, {
    status: "paid",
    paid_at: new Date().toISOString(),
    stripe_session_id: input.sessionId || job.stripe_session_id,
    stripe_payment_intent: input.paymentIntent || job.stripe_payment_intent,
    email: input.email ? normalizeEmail(input.email) : job.email,
  });
  job = (await getInstantMasterJob(job.id)) ?? job;
  return processInstantMasterJob(job.id, { wait: false });
}

export async function signedMasterUrls(job: InstantMasterJobRow) {
  const rawUrl = await getSignedR2Url(job.source_r2_key, R2_SIGNED_DOWNLOAD_TTL_SECONDS);
  const masterUrl = job.master_r2_key
    ? await getSignedR2Url(job.master_r2_key, R2_SIGNED_DOWNLOAD_TTL_SECONDS)
    : null;
  return { rawUrl, masterUrl };
}
