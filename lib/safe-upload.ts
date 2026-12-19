/** Public upload allowlists — block executables, scripts, HTML, SVG, archives. */

export const ALLOWED_AUDIO_EXT = [".mp3", ".wav", ".m4a", ".aac", ".ogg"] as const;
export const ALLOWED_VIDEO_EXT = [".mp4", ".mov", ".webm"] as const;
export const ALLOWED_IMAGE_EXT = [".jpg", ".jpeg", ".png", ".webp"] as const;

const BLOCKED_EXT = [
  ".exe",
  ".dll",
  ".bat",
  ".cmd",
  ".sh",
  ".ps1",
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".jsx",
  ".tsx",
  ".html",
  ".htm",
  ".svg",
  ".xml",
  ".php",
  ".py",
  ".rb",
  ".jar",
  ".apk",
  ".dmg",
  ".pkg",
  ".zip",
  ".rar",
  ".7z",
  ".tar",
  ".gz",
  ".tgz",
  ".iso",
  ".wasm",
  ".css",
  ".json",
];

const MIME_BY_EXT: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export type SafeMediaKind = "audio" | "video" | "image";

export function fileExtension(name: string) {
  const match = /\.[a-z0-9]+$/i.exec(name.trim());
  return match ? match[0].toLowerCase() : "";
}

export function resolveContentType(file: { name: string; type?: string | null }) {
  const ext = fileExtension(file.name);
  if (ext && MIME_BY_EXT[ext]) return MIME_BY_EXT[ext];
  const mime = (file.type || "").trim().toLowerCase();
  if (mime && mime !== "application/octet-stream") return mime;
  return "application/octet-stream";
}

export function classifySafeUpload(file: {
  name: string;
  type?: string | null;
}): { ok: true; kind: SafeMediaKind; contentType: string } | { ok: false; error: string } {
  const ext = fileExtension(file.name);
  const mime = (file.type || "").toLowerCase();

  if (!ext) {
    return { ok: false, error: "That file needs a supported extension (.mp3, .wav, .mp4, .jpg…)." };
  }
  if (BLOCKED_EXT.includes(ext) || ext === ".svg") {
    return {
      ok: false,
      error: "That file type isn’t allowed. Upload audio, video, or images only — no scripts, HTML, SVG, or archives.",
    };
  }

  if ((ALLOWED_AUDIO_EXT as readonly string[]).includes(ext)) {
    if (mime && !mime.startsWith("audio/") && mime !== "application/octet-stream") {
      return { ok: false, error: "That audio file’s type doesn’t match. Try .mp3, .wav, .m4a, .aac, or .ogg." };
    }
    return { ok: true, kind: "audio", contentType: resolveContentType(file) };
  }
  if ((ALLOWED_VIDEO_EXT as readonly string[]).includes(ext)) {
    if (mime && !mime.startsWith("video/") && mime !== "application/octet-stream") {
      return { ok: false, error: "That video file’s type doesn’t match. Try .mp4, .mov, or .webm." };
    }
    return { ok: true, kind: "video", contentType: resolveContentType(file) };
  }
  if ((ALLOWED_IMAGE_EXT as readonly string[]).includes(ext)) {
    if (mime && !mime.startsWith("image/") && mime !== "application/octet-stream") {
      return { ok: false, error: "That image file’s type doesn’t match. Try .jpg, .jpeg, .png, or .webp." };
    }
    return { ok: true, kind: "image", contentType: resolveContentType(file) };
  }

  return {
    ok: false,
    error: "Unsupported file. Use audio (.mp3 .wav .m4a .aac .ogg), video (.mp4 .mov .webm), or images (.jpg .png .webp).",
  };
}

export const PUBLIC_ACCEPT =
  ".mp3,.wav,.m4a,.aac,.ogg,.mp4,.mov,.webm,.jpg,.jpeg,.png,.webp,audio/mpeg,audio/wav,audio/mp4,audio/aac,audio/ogg,video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp";
