import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";
import {
  isR2HostedUrl,
  looksLikeR2ObjectKey,
  mediaProxyPathForKey,
} from "@/lib/r2-public-media";
import { resolveContentType } from "@/lib/safe-upload";

/** Short-lived signed GET for legacy previews / non-proxy public media. */
export const R2_SIGNED_PLAYBACK_TTL_SECONDS = 60 * 60;

/** Files at or above this size use S3/R2 multipart instead of a single PUT. */
export const R2_MULTIPART_THRESHOLD_BYTES = 100 * 1024 * 1024;
/** Target part size for multipart uploads (must be >= 5 MiB except the last part). */
export const R2_MULTIPART_PART_SIZE_BYTES = 16 * 1024 * 1024;

export type R2UploadResult =
  | { ok: true; stubbed: false; key: string; url: string | null }
  | { ok: true; stubbed: true; key: string; url: null }
  | { ok: false; stubbed: false; error: string };

function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() ?? "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() ?? "";
  const bucket =
    process.env.R2_BUCKET_NAME?.trim() || process.env.R2_BUCKET?.trim() || "";
  const endpoint =
    process.env.R2_ENDPOINT?.trim() ||
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "");
  const publicBase =
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim() ||
    process.env.R2_PUBLIC_URL?.trim() ||
    "";

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !endpoint) {
    return null;
  }

  return { accountId, accessKeyId, secretAccessKey, bucket, endpoint, publicBase };
}

export function isR2Configured() {
  return getR2Config() !== null;
}

export function getR2PublicBase() {
  return (
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim() ||
    process.env.R2_PUBLIC_URL?.trim() ||
    getR2Config()?.publicBase ||
    ""
  );
}

function sanitizeFilename(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120) || "upload.bin";
}

function buildKey(folder: string, filename: string) {
  const stamp = new Date().toISOString().slice(0, 10);
  return `${folder}/${stamp}/${randomUUID()}-${sanitizeFilename(filename)}`;
}

function createR2Client(config: NonNullable<ReturnType<typeof getR2Config>>) {
  return new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

/** Extract an R2 object key from `r2://…`, `/api/media/…`, a public CDN URL, or a raw key. */
export function extractR2Key(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value) return null;
  if (value.startsWith("r2://")) return value.slice("r2://".length).replace(/^\/+/, "") || null;

  if (value.startsWith("/api/media/")) {
    try {
      return decodeURIComponent(value.slice("/api/media/".length).replace(/^\/+/, "")) || null;
    } catch {
      return value.slice("/api/media/".length).replace(/^\/+/, "") || null;
    }
  }

  const publicBase = getR2PublicBase();
  if (publicBase && value.startsWith(publicBase.replace(/\/$/, ""))) {
    return value.slice(publicBase.replace(/\/$/, "").length).replace(/^\/+/, "") || null;
  }

  try {
    const url = new URL(value);
    if (url.pathname.startsWith("/api/media/")) {
      try {
        return decodeURIComponent(url.pathname.slice("/api/media/".length).replace(/^\/+/, "")) || null;
      } catch {
        return url.pathname.slice("/api/media/".length).replace(/^\/+/, "") || null;
      }
    }
    const path = url.pathname.replace(/^\/+/, "");
    // Only treat URL paths as keys for R2 hosts (or configured public base above).
    if (isR2HostedUrl(value) && path && !path.includes("..")) {
      return path;
    }
  } catch {
    if (looksLikeR2ObjectKey(value)) return value.replace(/^\/+/, "");
  }
  return null;
}

/** Client deliverables live here. Generic helpers refuse this prefix; only lib/studio/storage.ts signs it. */
export const STUDIO_DELIVERY_PREFIX = "studio-deliverables/";

export function isStudioDeliveryKey(key: string | null | undefined) {
  let value = (key || "").trim();
  for (let i = 0; i < 3 && value.includes("%"); i += 1) {
    try {
      value = decodeURIComponent(value);
    } catch {
      break;
    }
  }
  return /(^|[\\/:])studio-deliverables[\\/]/i.test(value);
}

export function studioDeliveryR2() {
  const config = getR2Config();
  if (!config) return null;
  const bucket = process.env.R2_PRIVATE_BUCKET_NAME?.trim() || config.bucket;
  return { client: createR2Client(config), bucket };
}

export async function getSignedR2Url(key: string, expiresIn = 60 * 60 * 6): Promise<string | null> {
  const config = getR2Config();
  if (!config || !key || isStudioDeliveryKey(key)) return null;
  try {
    const client = createR2Client(config);
    return await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: config.bucket, Key: key }),
      { expiresIn },
    );
  } catch (err) {
    console.error("[r2:sign]", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Resolve a stored URL / r2 key into a browser-playable http(s) URL. */
export async function resolvePlayableUrl(
  urlOrKey: string | null | undefined,
  r2Key?: string | null,
): Promise<string | null> {
  const raw = (urlOrKey || "").trim();
  if (isStudioDeliveryKey(raw) || isStudioDeliveryKey(r2Key)) return null;
  if (raw.startsWith("/api/media/")) return raw;

  const keyArg = (r2Key || "").trim().replace(/^\/+/, "");
  const fromRaw = extractR2Key(raw);
  const key = keyArg || fromRaw || null;

  const publicBase = getR2PublicBase().replace(/\/$/, "");
  const isLegacyPublicBase = Boolean(publicBase && raw.startsWith(publicBase));

  // External https (YouTube, etc.) — keep as-is when it is not an R2 public URL.
  if (/^https?:\/\//i.test(raw) && !isR2HostedUrl(raw) && !isLegacyPublicBase && !keyArg) {
    return raw;
  }

  if (!key) return null;

  const proxy = mediaProxyPathForKey(key);
  if (proxy) return proxy;

  // Legacy previews under beats/packs/vault/videos/ab-demos/reactions: short-lived signed GET.
  // Paid masters still ship only via purchase/freebie signed download routes.
  return getSignedR2Url(key, R2_SIGNED_PLAYBACK_TTL_SECONDS);
}

/**
 * Upload a File / Blob to Cloudflare R2.
 * If R2 env is missing, logs a stub and returns success so API routes keep working.
 */
export type R2Folder =
  | "bookings"
  | "reactions"
  | "beats"
  | "packs"
  | "vault"
  | "covers"
  | "videos"
  | "clips"
  | "previews"
  | "ab-demos"
  | "avatars"
  | "misc"
  | "newsletter"
  | "masters";

/** Max SigV4 / R2 presigned GET lifetime commonly used for broadcast download links. */
export const R2_SIGNED_DOWNLOAD_TTL_SECONDS = 7 * 24 * 60 * 60;

/** Best-effort delete of an R2 object. Never throws — logs and returns false on failure. */
export async function deleteFromR2(keyOrUrl: string | null | undefined): Promise<boolean> {
  const key = extractR2Key(keyOrUrl);
  if (!key || isStudioDeliveryKey(key)) return false;
  const config = getR2Config();
  if (!config) {
    console.info("[r2:delete:stub]", key);
    return false;
  }
  try {
    const client = createR2Client(config);
    await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    return true;
  } catch (err) {
    console.error("[r2:delete]", key, err instanceof Error ? err.message : err);
    return false;
  }
}

/** Create a time-limited PUT URL so the browser uploads directly to R2 (bypasses Vercel 4.5MB body limit). */
export async function createPresignedPutUpload(input: {
  folder: R2Folder;
  filename: string;
  contentType: string;
  /** Exact byte length. Signed into the PUT so R2 rejects a larger body. */
  contentLength: number;
  expiresIn?: number;
}): Promise<
  | { ok: true; key: string; uploadUrl: string; publicUrl: string | null; contentType: string }
  | { ok: false; error: string }
> {
  const config = getR2Config();
  if (!config) {
    return {
      ok: false,
      error:
        "R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME (or R2_BUCKET).",
    };
  }

  const contentType = input.contentType.trim() || "application/octet-stream";
  const key = buildKey(input.folder, input.filename || "upload.bin");

  try {
    const client = createR2Client(config);
    const uploadUrl = await getSignedUrl(
      client,
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: input.contentLength,
      }),
      { expiresIn: input.expiresIn ?? 60 * 10 },
    );
    return {
      ok: true,
      key,
      uploadUrl,
      publicUrl: publicUrlForKey(key),
      contentType,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not create R2 upload URL.";
    console.error("[r2:presign]", message);
    return { ok: false, error: message };
  }
}

/**
 * Browser-facing URL for an object key.
 * Allowlisted public media → `/api/media/...` (no r2.dev dependency).
 * Private prefixes (beats/packs/vault/…) → null; use signed download after purchase.
 */
export function publicUrlForKey(key: string): string | null {
  const normalized = (key || "").replace(/^\/+/, "");
  if (!normalized) return null;
  return mediaProxyPathForKey(normalized);
}

/**
 * Sync rewrite of stored cover/avatar/preview URLs that still point at *.r2.dev
 * (or a configured public base) onto `/api/media/...` when the key is allowlisted.
 */
export function rewriteStoredMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/api/media/")) return trimmed;
  const key = extractR2Key(trimmed);
  const proxy = mediaProxyPathForKey(key);
  if (proxy) return proxy;
  return trimmed;
}

export type R2ObjectStream = {
  body: ReadableStream<Uint8Array> | NodeJS.ReadableStream;
  contentType: string | null;
  contentLength: number | null;
  etag: string | null;
  acceptRanges: string | null;
  contentRange: string | null;
  lastModified: Date | null;
  statusCode: number;
};

/** Stream an object from R2 (optional HTTP Range). Caller must enforce key allowlists. */
export async function getR2ObjectStream(
  key: string,
  rangeHeader?: string | null,
): Promise<R2ObjectStream | null> {
  const config = getR2Config();
  const normalized = key.replace(/^\/+/, "");
  if (!config || !normalized || normalized.includes("..") || isStudioDeliveryKey(normalized)) return null;

  try {
    const client = createR2Client(config);
    const result = await client.send(
      new GetObjectCommand({
        Bucket: config.bucket,
        Key: normalized,
        ...(rangeHeader ? { Range: rangeHeader } : {}),
      }),
    );
    if (!result.Body) return null;

    const body = result.Body as ReadableStream<Uint8Array> | NodeJS.ReadableStream;
    const statusCode = rangeHeader && result.ContentRange ? 206 : 200;
    return {
      body,
      contentType: result.ContentType ?? null,
      contentLength: typeof result.ContentLength === "number" ? result.ContentLength : null,
      etag: result.ETag ?? null,
      acceptRanges: result.AcceptRanges ?? "bytes",
      contentRange: result.ContentRange ?? null,
      lastModified: result.LastModified ?? null,
      statusCode,
    };
  } catch (err) {
    const name = err && typeof err === "object" && "name" in err ? String((err as { name: string }).name) : "";
    if (name === "NoSuchKey" || name === "NotFound") return null;
    console.error("[r2:get]", normalized, err instanceof Error ? err.message : err);
    return null;
  }
}

async function streamToBuffer(body: ReadableStream<Uint8Array> | NodeJS.ReadableStream): Promise<Buffer> {
  if (typeof (body as ReadableStream<Uint8Array>).getReader === "function") {
    const reader = (body as ReadableStream<Uint8Array>).getReader();
    const chunks: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
    return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
  }
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array | Buffer | string>) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/** HEAD an R2 object for size/type without downloading bytes. Caller must enforce key allowlists. */
export async function headR2Object(
  key: string,
): Promise<{ contentLength: number | null; contentType: string | null } | null> {
  const config = getR2Config();
  const normalized = key.replace(/^\/+/, "");
  if (!config || !normalized || normalized.includes("..") || isStudioDeliveryKey(normalized)) return null;
  try {
    const client = createR2Client(config);
    const result = await client.send(
      new HeadObjectCommand({ Bucket: config.bucket, Key: normalized }),
    );
    return {
      contentLength: typeof result.ContentLength === "number" ? result.ContentLength : null,
      contentType: result.ContentType ?? null,
    };
  } catch (err) {
    const name = err && typeof err === "object" && "name" in err ? String((err as { name: string }).name) : "";
    if (name === "NoSuchKey" || name === "NotFound" || name === "NotFoundError") return null;
    console.error("[r2:head]", normalized, err instanceof Error ? err.message : err);
    return null;
  }
}

/** Download a private R2 object into memory. Caller must enforce key allowlists. */
export async function getR2ObjectBuffer(
  key: string,
): Promise<{ buffer: Buffer; contentType: string | null } | null> {
  const streamed = await getR2ObjectStream(key);
  if (!streamed) return null;
  try {
    const buffer = await streamToBuffer(streamed.body);
    return { buffer, contentType: streamed.contentType };
  } catch (err) {
    console.error("[r2:buffer]", key, err instanceof Error ? err.message : err);
    return null;
  }
}

/** Server-side PUT of a mastered (or other private) buffer. Never used for public media. */
export async function putR2Buffer(input: {
  key: string;
  body: Buffer;
  contentType: string;
}): Promise<{ ok: true; key: string } | { ok: false; error: string }> {
  const config = getR2Config();
  const key = input.key.replace(/^\/+/, "");
  if (!config) return { ok: false, error: "R2 is not configured." };
  if (!key || key.includes("..") || isStudioDeliveryKey(key)) return { ok: false, error: "Invalid R2 key." };
  try {
    const client = createR2Client(config);
    await client.send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: input.body,
        ContentType: input.contentType || "application/octet-stream",
      }),
    );
    return { ok: true, key };
  } catch (err) {
    const message = err instanceof Error ? err.message : "R2 upload failed.";
    console.error("[r2:put-buffer]", message);
    return { ok: false, error: message };
  }
}

export type MultipartInitResult =
  | {
      ok: true;
      key: string;
      uploadId: string;
      publicUrl: string | null;
      contentType: string;
      partSize: number;
      partCount: number;
    }
  | { ok: false; error: string };

/** Start a multipart upload; browser then PUTs each part to signed URLs. */
export async function initiateMultipartUpload(input: {
  folder: R2Folder;
  filename: string;
  contentType: string;
  size: number;
  partSize?: number;
}): Promise<MultipartInitResult> {
  const config = getR2Config();
  if (!config) {
    return {
      ok: false,
      error:
        "R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME (or R2_BUCKET).",
    };
  }

  const contentType = input.contentType.trim() || "application/octet-stream";
  const partSize = Math.max(5 * 1024 * 1024, input.partSize ?? R2_MULTIPART_PART_SIZE_BYTES);
  const partCount = Math.max(1, Math.ceil(input.size / partSize));
  if (partCount > 10_000) {
    return { ok: false, error: "File requires too many parts. Use a smaller file or larger part size." };
  }

  const key = buildKey(input.folder, input.filename || "upload.bin");

  try {
    const client = createR2Client(config);
    const result = await client.send(
      new CreateMultipartUploadCommand({
        Bucket: config.bucket,
        Key: key,
        ContentType: contentType,
      }),
    );
    if (!result.UploadId) {
      return { ok: false, error: "R2 did not return an uploadId for multipart init." };
    }
    return {
      ok: true,
      key,
      uploadId: result.UploadId,
      publicUrl: publicUrlForKey(key),
      contentType,
      partSize,
      partCount,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not initiate multipart upload.";
    console.error("[r2:multipart:init]", message);
    return { ok: false, error: message };
  }
}

/** Presign PUT URLs for one or more part numbers. */
export async function signMultipartPartUrls(input: {
  key: string;
  uploadId: string;
  partNumbers: number[];
  expiresIn?: number;
}): Promise<{ ok: true; parts: { partNumber: number; uploadUrl: string }[] } | { ok: false; error: string }> {
  const config = getR2Config();
  if (!config) {
    return { ok: false, error: "R2 is not configured." };
  }
  const key = input.key.trim().replace(/^\//, "");
  const uploadId = input.uploadId.trim();
  if (!key || !uploadId || isStudioDeliveryKey(key)) {
    return { ok: false, error: "key and uploadId are required." };
  }
  const numbers = [...new Set(input.partNumbers)]
    .map((n) => Number(n))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 10_000)
    .sort((a, b) => a - b);
  if (numbers.length === 0) {
    return { ok: false, error: "At least one valid partNumber is required." };
  }
  if (numbers.length > 50) {
    return { ok: false, error: "Sign at most 50 parts per request." };
  }

  try {
    const client = createR2Client(config);
    const expiresIn = input.expiresIn ?? 60 * 30;
    const parts = await Promise.all(
      numbers.map(async (partNumber) => ({
        partNumber,
        uploadUrl: await getSignedUrl(
          client,
          new UploadPartCommand({
            Bucket: config.bucket,
            Key: key,
            UploadId: uploadId,
            PartNumber: partNumber,
          }),
          { expiresIn },
        ),
      })),
    );
    return { ok: true, parts };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not sign multipart part URLs.";
    console.error("[r2:multipart:sign]", message);
    return { ok: false, error: message };
  }
}

export async function completeMultipartUpload(input: {
  key: string;
  uploadId: string;
  parts: { partNumber: number; etag: string }[];
}): Promise<{ ok: true; key: string; publicUrl: string | null } | { ok: false; error: string }> {
  const config = getR2Config();
  if (!config) {
    return { ok: false, error: "R2 is not configured." };
  }
  const key = input.key.trim().replace(/^\//, "");
  const uploadId = input.uploadId.trim();
  if (!key || !uploadId || isStudioDeliveryKey(key)) {
    return { ok: false, error: "key and uploadId are required." };
  }
  const parts = input.parts
    .map((p) => ({
      PartNumber: Number(p.partNumber),
      ETag: String(p.etag || "").replace(/^"+|"+$/g, "").trim(),
    }))
    .filter((p) => Number.isInteger(p.PartNumber) && p.PartNumber >= 1 && p.ETag)
    .sort((a, b) => a.PartNumber - b.PartNumber);

  if (parts.length === 0) {
    return { ok: false, error: "No completed parts with ETags to finalize." };
  }

  try {
    const client = createR2Client(config);
    await client.send(
      new CompleteMultipartUploadCommand({
        Bucket: config.bucket,
        Key: key,
        UploadId: uploadId,
        MultipartUpload: {
          Parts: parts.map((p) => ({
            PartNumber: p.PartNumber,
            ETag: `"${p.ETag}"`,
          })),
        },
      }),
    );
    return {
      ok: true,
      key,
      publicUrl: publicUrlForKey(key),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not complete multipart upload.";
    console.error("[r2:multipart:complete]", message);
    return { ok: false, error: message };
  }
}

export async function abortMultipartUpload(input: {
  key: string;
  uploadId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const config = getR2Config();
  if (!config) {
    return { ok: false, error: "R2 is not configured." };
  }
  const key = input.key.trim().replace(/^\//, "");
  const uploadId = input.uploadId.trim();
  if (!key || !uploadId || isStudioDeliveryKey(key)) {
    return { ok: false, error: "key and uploadId are required." };
  }

  try {
    const client = createR2Client(config);
    await client.send(
      new AbortMultipartUploadCommand({
        Bucket: config.bucket,
        Key: key,
        UploadId: uploadId,
      }),
    );
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not abort multipart upload.";
    console.error("[r2:multipart:abort]", message);
    return { ok: false, error: message };
  }
}

export async function uploadToR2(
  file: File,
  folder: R2Folder = "misc",
): Promise<R2UploadResult> {
  const config = getR2Config();
  const key = buildKey(folder, file.name || "upload.bin");

  if (!config) {
    console.info("[r2:stub]", {
      folder,
      key,
      name: file.name,
      type: file.type,
      size: file.size,
    });
    return { ok: true, stubbed: true, key, url: null };
  }

  try {
    const client = createR2Client(config);
    const body = Buffer.from(await file.arrayBuffer());
    const contentType = resolveContentType(file);
    await client.send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );

    let url = publicUrlForKey(key);
    if (!url) {
      // Private prefixes: keep a stable key ref; signed URLs are minted at read/purchase time.
      url = `r2://${key}`;
    }

    return {
      ok: true,
      stubbed: false,
      key,
      url,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "R2 upload failed.";
    console.error("[r2:error]", message);
    return { ok: false, stubbed: false, error: message };
  }
}
