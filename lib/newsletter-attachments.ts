import {
  extractR2Key,
  getSignedR2Url,
  publicUrlForKey,
  R2_SIGNED_DOWNLOAD_TTL_SECONDS,
} from "@/lib/r2";

export type BroadcastAttachmentInput = {
  key: string;
  filename: string;
  size: number;
  contentType?: string;
  url?: string;
};

export type ResolvedBroadcastAttachment = {
  key: string;
  filename: string;
  size: number;
  contentType: string;
  url: string;
};

export function formatAttachmentBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

/** True for image/* mime or common image extensions (png/jpg/jpeg/webp/gif). */
export function isInlineImageAttachment(file: {
  filename: string;
  contentType?: string;
}) {
  const mime = (file.contentType || "").toLowerCase().split(";")[0]?.trim() || "";
  if (mime.startsWith("image/")) {
    return (
      mime === "image/png" ||
      mime === "image/jpeg" ||
      mime === "image/jpg" ||
      mime === "image/webp" ||
      mime === "image/gif"
    );
  }
  const match = /\.[a-z0-9]+$/i.exec(file.filename.trim());
  const ext = match ? match[0].toLowerCase() : "";
  return IMAGE_EXT.has(ext);
}

export function parseBroadcastAttachments(raw: unknown): BroadcastAttachmentInput[] {
  if (!Array.isArray(raw)) return [];
  const out: BroadcastAttachmentInput[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const key = typeof record.key === "string" ? record.key.trim() : "";
    const filename = typeof record.filename === "string" ? record.filename.trim() : "";
    const size = typeof record.size === "number" ? record.size : Number(record.size);
    if (!key || !filename || !Number.isFinite(size) || size < 0) continue;
    // Only accept newsletter (or known) R2 keys — never arbitrary remote URLs as keys.
    const extracted = extractR2Key(key) || (key.startsWith("newsletter/") ? key : null);
    if (!extracted || !extracted.startsWith("newsletter/")) continue;
    out.push({
      key: extracted,
      filename: filename.slice(0, 180),
      size,
      contentType: typeof record.contentType === "string" ? record.contentType : "application/octet-stream",
      url: typeof record.url === "string" ? record.url.trim() : undefined,
    });
  }
  return out.slice(0, 20);
}

export async function resolveBroadcastAttachments(
  inputs: BroadcastAttachmentInput[],
): Promise<ResolvedBroadcastAttachment[]> {
  const resolved: ResolvedBroadcastAttachment[] = [];
  for (const item of inputs) {
    const publicUrl = publicUrlForKey(item.key);
    const signed =
      publicUrl ||
      (await getSignedR2Url(item.key, R2_SIGNED_DOWNLOAD_TTL_SECONDS)) ||
      (item.url && /^https?:\/\//i.test(item.url) ? item.url : null);
    if (!signed) continue;
    resolved.push({
      key: item.key,
      filename: item.filename,
      size: item.size,
      contentType: item.contentType || "application/octet-stream",
      url: signed,
    });
  }
  return resolved;
}
