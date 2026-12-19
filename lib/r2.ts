import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { randomUUID } from "crypto";
import { resolveContentType } from "@/lib/safe-upload";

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
  const publicBase = process.env.R2_PUBLIC_URL?.trim() || "";

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !endpoint) {
    return null;
  }

  return { accountId, accessKeyId, secretAccessKey, bucket, endpoint, publicBase };
}

export function isR2Configured() {
  return getR2Config() !== null;
}

function sanitizeFilename(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120) || "upload.bin";
}

function buildKey(folder: string, filename: string) {
  const stamp = new Date().toISOString().slice(0, 10);
  return `${folder}/${stamp}/${randomUUID()}-${sanitizeFilename(filename)}`;
}

function publicUrlFor(key: string, publicBase: string) {
  if (!publicBase) return null;
  return `${publicBase.replace(/\/$/, "")}/${key}`;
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
  | "ab-demos"
  | "misc";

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
    const client = new S3Client({
      region: "auto",
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });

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

    return {
      ok: true,
      stubbed: false,
      key,
      url: publicUrlFor(key, config.publicBase),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "R2 upload failed.";
    console.error("[r2:error]", message);
    return { ok: false, stubbed: false, error: message };
  }
}
