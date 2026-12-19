import type { AccountTierId } from "@/lib/account-data";

export type VaultReleaseType = "mixtape" | "album" | "beat_tape" | "dj_mix";

export type VaultTrack = {
  id: string;
  releaseId: string;
  trackNumber: number;
  title: string;
  durationSec: number | null;
  r2AudioKey: string | null;
  waveformJson: unknown;
  allowOfflineDownload: boolean;
  createdAt: string;
};

export type VaultRelease = {
  id: string;
  creatorId: string | null;
  title: string;
  type: VaultReleaseType;
  coverUrl: string | null;
  releaseDate: string | null;
  minTier: AccountTierId;
  isPublished: boolean;
  attestationHash: string | null;
  createdAt: string;
  tracks: VaultTrack[];
};

export function releaseTypeLabel(type: VaultReleaseType) {
  switch (type) {
    case "beat_tape":
      return "Beat tape";
    case "dj_mix":
      return "DJ mix";
    case "album":
      return "Album";
    case "mixtape":
      return "Mixtape";
    default:
      return "Release";
  }
}

export function formatDuration(sec: number | null | undefined) {
  if (sec == null || sec < 0 || Number.isNaN(sec)) return null;
  const minutes = Math.floor(sec / 60);
  const seconds = Math.floor(sec % 60);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
