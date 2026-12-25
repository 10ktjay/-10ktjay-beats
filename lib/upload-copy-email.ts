import { SUPPORT_EMAIL } from "@/lib/brand";
import type { MediaAttachment } from "@/lib/hub";
import { formatOwnerBlock } from "@/lib/owner-notify";
import {
  extractR2Key,
  getR2ObjectBuffer,
  getSignedR2Url,
  headR2Object,
  isR2Configured,
  R2_SIGNED_DOWNLOAD_TTL_SECONDS,
} from "@/lib/r2";
import { isResendConfigured, sendEmail } from "@/lib/resend";

/** Inbox for backend copies of submitter uploads. */
export const UPLOAD_COPY_EMAIL = SUPPORT_EMAIL;

/** Attach files at or under 25 MB. Larger files go out as a signed R2 link. */
export const UPLOAD_COPY_ATTACH_MAX_BYTES = 25 * 1024 * 1024;

/** Keep total raw attachments under Resend's 40 MB email cap (base64 overhead). */
const UPLOAD_COPY_ATTACH_TOTAL_MAX_BYTES = 28 * 1024 * 1024;

const UPLOAD_COPY_PREFIXES = ["reactions/", "misc/", "bookings/", "masters/"] as const;

export type UploadCopyFile = {
  key: string;
  name?: string | null;
  mime?: string | null;
  size?: number | null;
};

export type UploadCopyInput = {
  kind: string;
  subject: string;
  lines: Array<string | null | undefined | false>;
  files: UploadCopyFile[];
  replyTo?: string;
};

export function isUploadCopyKey(key: string | null | undefined) {
  const normalized = (key || "").replace(/^\/+/, "");
  if (!normalized || normalized.includes("..") || normalized.includes("\\")) return false;
  return UPLOAD_COPY_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export function filesFromMedia(media: MediaAttachment[] | null | undefined): UploadCopyFile[] {
  if (!media?.length) return [];
  const files: UploadCopyFile[] = [];
  const seen = new Set<string>();
  for (const item of media) {
    if (item.type === "link") continue;
    const key = (item.r2_key || extractR2Key(item.url) || "").replace(/^\/+/, "");
    if (!isUploadCopyKey(key) || seen.has(key)) continue;
    seen.add(key);
    files.push({
      key,
      name: item.name,
      mime: item.mime,
    });
  }
  return files;
}

function safeFilename(name: string | null | undefined, key: string) {
  const fromName = (name || "").trim();
  const fromKey = key.split("/").pop() || "upload.bin";
  const raw = fromName || fromKey;
  return raw.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120) || "upload.bin";
}

function formatBytes(bytes: number | null) {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "unknown size";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Email 10ktjaymusic a backend copy of a submitter upload.
 * Never throws. Missing Resend/R2 is logged; the original request must still succeed.
 */
export async function notifyUploadCopy(input: UploadCopyInput): Promise<void> {
  const files = input.files.filter((file) => isUploadCopyKey(file.key));
  if (!files.length) return;

  try {
    if (!isResendConfigured()) {
      console.error("[upload-copy:error]", {
        to: UPLOAD_COPY_EMAIL,
        kind: input.kind,
        subject: input.subject,
        files: files.map((file) => file.key),
        reason: "Resend is not configured (RESEND_API_KEY / RESEND_FROM_EMAIL).",
      });
      await sendEmail({
        to: UPLOAD_COPY_EMAIL,
        subject: `[UPLOAD COPY] ${input.subject}`,
        text: formatOwnerBlock([`New ${input.kind} upload`, "", ...input.lines]),
        replyTo: input.replyTo,
      });
      return;
    }

    const attachments: Array<{ filename: string; content: Buffer; contentType?: string }> = [];
    let attachedBytes = 0;
    const fileLines: string[] = [];

    for (const file of files) {
      const filename = safeFilename(file.name, file.key);
      const head = isR2Configured() ? await headR2Object(file.key) : null;
      const size =
        (head?.contentLength != null && head.contentLength >= 0 ? head.contentLength : null) ??
        (typeof file.size === "number" && Number.isFinite(file.size) ? file.size : null);
      const mime = file.mime || head?.contentType || undefined;
      const canAttach =
        Boolean(isResendConfigured()) &&
        size != null &&
        size > 0 &&
        size <= UPLOAD_COPY_ATTACH_MAX_BYTES &&
        attachedBytes + size <= UPLOAD_COPY_ATTACH_TOTAL_MAX_BYTES;

      if (canAttach) {
        const downloaded = await getR2ObjectBuffer(file.key);
        if (
          downloaded &&
          downloaded.buffer.length > 0 &&
          downloaded.buffer.length <= UPLOAD_COPY_ATTACH_MAX_BYTES &&
          attachedBytes + downloaded.buffer.length <= UPLOAD_COPY_ATTACH_TOTAL_MAX_BYTES
        ) {
          attachments.push({
            filename,
            content: downloaded.buffer,
            contentType: mime || downloaded.contentType || undefined,
          });
          attachedBytes += downloaded.buffer.length;
          fileLines.push(
            `${filename} · ${formatBytes(downloaded.buffer.length)} · attached · ${file.key}`,
          );
          continue;
        }
        console.error("[upload-copy:attach]", file.key, "Could not download R2 object for attachment.");
      }

      const signed = isR2Configured()
        ? await getSignedR2Url(file.key, R2_SIGNED_DOWNLOAD_TTL_SECONDS)
        : null;
      const reason =
        size != null && size > UPLOAD_COPY_ATTACH_MAX_BYTES
          ? "over 25 MB — download link"
          : "download link (attachment unavailable)";
      fileLines.push(`${filename} · ${formatBytes(size)} · ${reason} · ${file.key}`);
      if (signed) {
        fileLines.push(`Download (expires in 7 days): ${signed}`);
      } else {
        fileLines.push("Download link unavailable — R2 signing is not configured or the object is missing.");
        console.error("[upload-copy:link]", file.key, "Could not create a signed R2 download URL.");
      }
    }

    const result = await sendEmail({
      to: UPLOAD_COPY_EMAIL,
      subject: input.subject.startsWith("[UPLOAD COPY]")
        ? input.subject
        : `[UPLOAD COPY] ${input.subject}`,
      text: formatOwnerBlock([
        `New ${input.kind} upload`,
        "",
        ...input.lines,
        "",
        "Files:",
        ...fileLines,
      ]),
      replyTo: input.replyTo,
      attachments: attachments.length ? attachments : undefined,
    });

    if (!result.ok) {
      console.error("[upload-copy:error]", input.kind, result.error);
      return;
    }
    if (result.stubbed) {
      console.info("[upload-copy:stub]", input.kind, input.subject);
    }
  } catch (err) {
    console.error("[upload-copy:error]", input.kind, err instanceof Error ? err.message : err);
  }
}
