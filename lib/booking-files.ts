import { isMixMasterBundleId } from "@/lib/catalog";
import { podcastGroup, podcastGroupFromId } from "@/lib/podcast";
import type { MixPackage } from "@/lib/types";

/** Client Book Me files go straight to R2. Keep in sync with R2_PRESIGN_MAX_BYTES.bookings. */
export const BOOKING_FILE_MAX_BYTES = 2 * 1024 * 1024 * 1024;

export const BOOKING_FILE_ACCEPT =
  ".zip,.rar,.7z,.wav,.aiff,.aif,.flac,.mp3,.m4a,.aac,.ogg,.mp4,.mov,.webm,audio/*,video/*,application/zip";

const BOOKING_ARCHIVE_EXT = new Set([".zip", ".rar", ".7z"]);
const BOOKING_AUDIO_EXT = new Set([".wav", ".aiff", ".aif", ".flac", ".mp3", ".m4a", ".aac", ".ogg"]);
const BOOKING_VIDEO_EXT = new Set([".mp4", ".mov", ".webm"]);

export function bookingFileExtension(name: string) {
  const match = /\.[a-z0-9]+$/i.exec(name.trim());
  return match ? match[0].toLowerCase() : "";
}

export function isAllowedBookingFilename(name: string) {
  const ext = bookingFileExtension(name);
  return BOOKING_ARCHIVE_EXT.has(ext) || BOOKING_AUDIO_EXT.has(ext) || BOOKING_VIDEO_EXT.has(ext);
}

/** Mix packages that need stems, plus every video / bundle booking. */
export function packageNeedsClientFiles(pkg: MixPackage | null | undefined) {
  if (!pkg) return false;
  if (pkg.category === "mix") return pkg.id !== "queue-skip" && pkg.id !== "full-review";
  return true;
}

export function bookingBundleTierLabel(pkg: MixPackage) {
  const podcast = podcastGroupFromId(pkg.id);
  if (podcast) return `Podcast Editing · ${podcastGroup(podcast).shortLabel}`;
  if (isMixMasterBundleId(pkg.id)) {
    if (pkg.id.endsWith("-3")) return "3-Track Pack";
    if (pkg.id.endsWith("-5")) return "5-Track EP";
  }
  if (pkg.id === "clip-6") return "6-Clip Pack";
  if (pkg.id === "clip-20") return "20-Clip Pack";
  if (pkg.category === "bundle") return "Release bundle";
  return "Single";
}

export function formatBookingBytes(bytes: number | null | undefined) {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "unknown size";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
