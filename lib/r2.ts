import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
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

function publicUrlFor(key: string, publicBase: string) {
  if (!publicBase) return null;
  return `${publicBase.replace(/\/$/, "")}/${key.replace(/^\//, "")}`;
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

/** Extract an R2 object key from `r2://…`, a public CDN URL, or a raw key. */
export function extractR2Key(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value) return null;
  if (value.startsWith("r2://")) return value.slice("r2://".length).replace(/^\//, "") || null;

  const publicBase = getR2PublicBase();
  if (publicBase && value.startsWith(publicBase.replace(/\/$/, ""))) {
    return value.slice(publicBase.replace(/\/$/, "").length).replace(/^\//, "") || null;
  }

  try {
    const url = new URL(value);
    const path = url.pathname.replace(/^\//, "");
    if (/^(bookings|reactions|beats|packs|vault|covers|videos|ab-demos|avatars|misc)\//.test(path)) {
      return path;
    }
  } catch {
    if (/^(bookings|reactions|beats|packs|vault|covers|videos|ab-demos|avatars|misc)\//.test(value)) {
      return value;
    }
  }
  return null;
}

export async function getSignedR2Url(key: string, expiresIn = 60 * 60 * 6): Promise<string | null> {
  const config = getR2Config();
  if (!config || !key) return null;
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
  if (/^https?:\/\//i.test(raw) && !raw.startsWith("r2://")) return raw;

  const key = (r2Key && r2Key.trim()) || extractR2Key(raw);
  if (!key) return raw && /^https?:\/\//i.test(raw) ? raw : null;

  const publicBase = getR2PublicBase();
  if (publicBase) return publicUrlFor(key, publicBase);

  return getSignedR2Url(key);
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
  | "avatars"
  | "misc";

/** Best-effort delete of an R2 object. Never throws — logs and returns false on failure. */
export async function deleteFromR2(keyOrUrl: string | null | undefined): Promise<boolean> {
  const key = extractR2Key(keyOrUrl);
  if (!key) return false;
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
      }),
      { expiresIn: input.expiresIn ?? 60 * 10 },
    );
    const publicBase = config.publicBase || getR2PublicBase();
    return {
      ok: true,
      key,
      uploadUrl,
      publicUrl: publicUrlFor(key, publicBase),
      contentType,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not create R2 upload URL.";
    console.error("[r2:presign]", message);
    return { ok: false, error: message };
  }
}

export function publicUrlForKey(key: string): string | null {
  return publicUrlFor(key, getR2PublicBase());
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

    const publicBase = config.publicBase || getR2PublicBase();
    let url = publicUrlFor(key, publicBase);
    if (!url) {
      url = await getSignedR2Url(key);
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
