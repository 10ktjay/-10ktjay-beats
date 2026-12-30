import { randomBytes } from "node:crypto";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { bookingFileExtension } from "@/lib/booking-files";
import { STUDIO_DELIVERY_PREFIX, studioDeliveryR2 } from "@/lib/r2";

export const PREVIEW_TTL_SECONDS = 15 * 60;
export const FINAL_TTL_SECONDS = 10 * 60;
export const DELIVERY_MAX_BYTES = 5 * 1000 * 1000 * 1000;

const MEDIA_TYPES: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".flac": "audio/flac",
  ".aif": "audio/aiff",
  ".aiff": "audio/aiff",
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
};
const FINAL_TYPES: Record<string, string> = {
  ...MEDIA_TYPES,
  ".zip": "application/zip",
  ".rar": "application/vnd.rar",
  ".7z": "application/x-7z-compressed",
  ".pdf": "application/pdf",
};

export type DeliveryKind = "preview" | "final";

export function deliveryContentType(kind: DeliveryKind, filename: string) {
  const ext = bookingFileExtension(filename);
  return (kind === "preview" ? MEDIA_TYPES : FINAL_TYPES)[ext] ?? null;
}

export function safeDeliveryName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-120) || "file";
}

export function isDeliveryKeyFor(key: string, orderId: string, kind: DeliveryKind) {
  return key.startsWith(`${STUDIO_DELIVERY_PREFIX}${orderId}/${kind}/`) && !key.includes("..") && /^[a-zA-Z0-9._/-]+$/.test(key);
}

export async function createDeliveryUpload(orderId: string, kind: DeliveryKind, filename: string, size: number) {
  const contentType = deliveryContentType(kind, filename);
  if (!contentType) {
    return { ok: false as const, error: kind === "preview" ? "Preview must be an audio or video file." : "Unsupported file type." };
  }
  if (!Number.isFinite(size) || size <= 0 || size > DELIVERY_MAX_BYTES) {
    return { ok: false as const, error: "Files must be between 1 byte and 5 GB." };
  }
  const r2 = studioDeliveryR2();
  if (!r2) return { ok: false as const, error: "R2 storage is not configured." };
  const key = `${STUDIO_DELIVERY_PREFIX}${orderId}/${kind}/${randomBytes(24).toString("hex")}-${safeDeliveryName(filename)}`;
  const uploadUrl = await getSignedUrl(
    r2.client,
    new PutObjectCommand({ Bucket: r2.bucket, Key: key, ContentType: contentType, ContentLength: size }),
    { expiresIn: 60 * 60 },
  );
  return { ok: true as const, key, uploadUrl, contentType };
}

export async function deliveryObjectExists(key: string) {
  const r2 = studioDeliveryR2();
  if (!r2) return false;
  try {
    await r2.client.send(new HeadObjectCommand({ Bucket: r2.bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}

/** Callers must check ownership and payment first. */
export async function signDeliveryUrl(key: string, kind: DeliveryKind, filename: string) {
  const r2 = studioDeliveryR2();
  if (!r2 || !key.startsWith(STUDIO_DELIVERY_PREFIX)) return null;
  const contentType = deliveryContentType(kind, filename) ?? "application/octet-stream";
  return getSignedUrl(
    r2.client,
    new GetObjectCommand({
      Bucket: r2.bucket,
      Key: key,
      ResponseContentType: contentType,
      ResponseContentDisposition: kind === "final" ? `attachment; filename="${safeDeliveryName(filename)}"` : "inline",
      ResponseCacheControl: "private, no-store",
    }),
    { expiresIn: kind === "final" ? FINAL_TTL_SECONDS : PREVIEW_TTL_SECONDS },
  );
}
