import { createHash } from "node:crypto";
import { ALLOWED_AUDIO_EXT, classifySafeUpload, fileExtension } from "@/lib/safe-upload";
import {
  INSTANT_MASTER_MAX_BYTES,
  INSTANT_MASTER_PRICE_USD,
} from "@/lib/instant-master-public";

export { INSTANT_MASTER_MAX_BYTES, INSTANT_MASTER_PRICE_USD };
export const INSTANT_MASTER_FOLDER_PREFIX = "masters/";
export const INSTANT_MASTER_ONE_STEP_BYTES = 4 * 1024 * 1024;

export const INSTANT_MASTER_AUDIO_EXT = [...ALLOWED_AUDIO_EXT, ".aiff", ".aif", ".flac"] as const;

export type InstantMasterJobStatus =
  | "uploaded"
  | "awaiting_payment"
  | "paid"
  | "processing"
  | "ready"
  | "failed";

export type FreeMasterClaimStatus = "granted" | "claimed" | "processing" | "ready" | "failed" | "blocked";

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function hashEmail(email: string) {
  return createHash("sha256").update(normalizeEmail(email), "utf8").digest("hex");
}

export function hashIp(ip: string) {
  return createHash("sha256").update(`instant-master:${ip.trim() || "unknown"}`, "utf8").digest("hex");
}

export function classifyInstantMasterFile(file: { name: string; type?: string | null; size: number }) {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false as const, error: "Choose an audio file to master." };
  }
  if (file.size > INSTANT_MASTER_MAX_BYTES) {
    return {
      ok: false as const,
      error: `File too large. Instant AI Master accepts up to ${Math.round(INSTANT_MASTER_MAX_BYTES / (1024 * 1024))} MB.`,
    };
  }
  const ext = fileExtension(file.name);
  if (!(INSTANT_MASTER_AUDIO_EXT as readonly string[]).includes(ext)) {
    return {
      ok: false as const,
      error: "Use WAV, AIFF, FLAC, MP3, M4A, AAC, or OGG.",
    };
  }
  if ((ALLOWED_AUDIO_EXT as readonly string[]).includes(ext)) {
    const safe = classifySafeUpload({ name: file.name, type: file.type });
    if (!safe.ok || safe.kind !== "audio") {
      return { ok: false as const, error: safe.ok ? "Audio files only." : safe.error };
    }
    return { ok: true as const, contentType: safe.contentType, ext };
  }
  const mime = (file.type || "").toLowerCase();
  const contentType =
    ext === ".flac" ? "audio/flac" : ext === ".aiff" || ext === ".aif" ? "audio/aiff" : mime || "application/octet-stream";
  return { ok: true as const, contentType, ext };
}

export function isMasterObjectKey(key: string | null | undefined) {
  const normalized = (key || "").replace(/^\/+/, "");
  return Boolean(normalized) && normalized.startsWith(INSTANT_MASTER_FOLDER_PREFIX) && !normalized.includes("..");
}

export { INSTANT_MASTER_COMPLEMENT_COPY } from "@/lib/instant-master-public";
