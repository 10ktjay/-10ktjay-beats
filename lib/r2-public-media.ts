/** Prefixes the public `/api/media/[...key]` route may stream. Masters stay out. */
export const PUBLIC_MEDIA_PREFIXES = ["previews/", "covers/", "avatars/", "clips/"] as const;

export type PublicMediaPrefix = (typeof PUBLIC_MEDIA_PREFIXES)[number];

const KEY_FOLDER_RE =
  /^(bookings|reactions|beats|packs|vault|covers|videos|clips|previews|ab-demos|avatars|misc|newsletter|masters)\//;

/** True when an object key is safe to expose via the durable media proxy. */
export function isPublicMediaKey(key: string | null | undefined): boolean {
  const normalized = (key || "").replace(/^\/+/, "");
  if (!normalized || normalized.includes("..") || normalized.includes("\\")) return false;
  return PUBLIC_MEDIA_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

/** App-relative URL for allowlisted keys. Never points at r2.dev. */
export function mediaProxyPathForKey(key: string | null | undefined): string | null {
  const normalized = (key || "").replace(/^\/+/, "");
  if (!isPublicMediaKey(normalized)) return null;
  return `/api/media/${normalized.split("/").map(encodeURIComponent).join("/")}`;
}

export function looksLikeR2ObjectKey(value: string): boolean {
  const normalized = value.replace(/^\/+/, "");
  return KEY_FOLDER_RE.test(normalized) && !normalized.includes("..");
}

/** Hosts that used to serve the bucket via Cloudflare's public development URL / S3 API. */
export function isR2HostedUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return (
      host.endsWith(".r2.dev") ||
      host.includes("r2.cloudflarestorage.com") ||
      host.endsWith(".cloudflarestorage.com")
    );
  } catch {
    return false;
  }
}
