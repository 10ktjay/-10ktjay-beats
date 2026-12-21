import { getR2ObjectStream, isR2Configured } from "@/lib/r2";
import { isPublicMediaKey } from "@/lib/r2-public-media";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { isMediaKeyPubliclyAllowed } from "@/lib/visibility";

type Ctx = { params: Promise<{ key: string[] }> };

function guessContentType(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".m4a")) return "audio/mp4";
  if (lower.endsWith(".aac")) return "audio/aac";
  if (lower.endsWith(".ogg")) return "audio/ogg";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  return "application/octet-stream";
}

function normalizeKey(parts: string[] | undefined): string | null {
  if (!parts?.length) return null;
  const joined = parts
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    })
    .join("/");
  const key = joined.replace(/^\/+/, "");
  if (!key || key.includes("..") || key.includes("\\") || key.includes("\0")) return null;
  return key;
}

/**
 * Public media proxy for allowlisted R2 prefixes only:
 * previews/, covers/, avatars/, clips/
 * Blocks beats/, packs/, vault/ (and every other master prefix).
 */
export async function GET(request: Request, context: Ctx) {
  const { key: parts } = await context.params;
  const key = normalizeKey(parts);
  if (!key || !isPublicMediaKey(key)) {
    return new Response("Not found", { status: 404 });
  }

  if (!isR2Configured()) {
    return new Response("Media storage is not configured.", { status: 503 });
  }

  // Block previews/clips that belong to hidden or soft-deleted catalog rows.
  const admin = createServiceRoleClient();
  if (admin) {
    const allowed = await isMediaKeyPubliclyAllowed(admin, key);
    if (!allowed) return new Response("Not found", { status: 404 });
  }

  const range = request.headers.get("range");
  const object = await getR2ObjectStream(key, range);
  if (!object) {
    return new Response("Not found", { status: 404 });
  }

  const headers = new Headers();
  headers.set("Content-Type", object.contentType || guessContentType(key));
  headers.set("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
  // Byte-range seeking for HTMLAudioElement / waveform decode (206 + Content-Range).
  headers.set("Accept-Ranges", object.acceptRanges || "bytes");
  if (object.contentLength != null) headers.set("Content-Length", String(object.contentLength));
  if (object.contentRange) headers.set("Content-Range", object.contentRange);
  if (object.etag) headers.set("ETag", object.etag);
  if (object.lastModified) headers.set("Last-Modified", object.lastModified.toUTCString());
  headers.set("X-Content-Type-Options", "nosniff");

  return new Response(object.body as BodyInit, {
    status: object.statusCode,
    headers,
  });
}

export async function HEAD(request: Request, context: Ctx) {
  const response = await GET(request, context);
  return new Response(null, { status: response.status, headers: response.headers });
}
