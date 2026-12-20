import type { MediaAttachment } from "@/lib/hub";
import { validateExternalLink } from "@/lib/link-preview";
import { publicUrlForKey } from "@/lib/r2";

const MEDIA_TYPES = new Set(["audio", "video", "image", "link"]);

/** Parse pre-uploaded media refs from a JSON body (after direct R2 PUT). */
export function parseUploadedMedia(
  raw: unknown,
  externalLink?: string | null,
): { media: MediaAttachment[]; error?: string } {
  const media: MediaAttachment[] = [];

  const link = (externalLink ?? "").trim();
  if (link) {
    const preview = validateExternalLink(link);
    if (!preview.ok) return { media: [], error: preview.error };
    media.push({ type: "link", url: preview.url, name: preview.platform });
  }

  if (!Array.isArray(raw)) return { media };

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const type = String(row.type ?? "").trim();
    if (!MEDIA_TYPES.has(type)) {
      return { media: [], error: `Invalid media type: ${type || "(empty)"}` };
    }
    if (type === "link") {
      const url = String(row.url ?? "").trim();
      if (!url) return { media: [], error: "Link media requires a url." };
      const preview = validateExternalLink(url);
      if (!preview.ok) return { media: [], error: preview.error };
      media.push({ type: "link", url: preview.url, name: String(row.name ?? preview.platform) });
      continue;
    }

    const key = String(row.r2_key ?? row.key ?? "").trim();
    let url = String(row.url ?? "").trim();
    if (key) url = url || publicUrlForKey(key) || "";
    if (!url) {
      return {
        media: [],
        error:
          "Uploaded media needs a public URL. Set NEXT_PUBLIC_R2_PUBLIC_URL or R2_PUBLIC_URL, or pass url with r2_key.",
      };
    }
    media.push({
      type: type as MediaAttachment["type"],
      url,
      r2_key: key || null,
      mime: typeof row.mime === "string" ? row.mime : null,
      name: typeof row.name === "string" ? row.name : null,
    });
  }

  return { media };
}

export function parseCoordsFromBody(body: {
  lat?: number | null;
  lng?: number | null;
}): { lat: number | null; lng: number | null } {
  const lat = typeof body.lat === "number" && Number.isFinite(body.lat) ? body.lat : null;
  const lng = typeof body.lng === "number" && Number.isFinite(body.lng) ? body.lng : null;
  return { lat, lng };
}

/** @deprecated FormData path — prefer parseUploadedMedia after direct R2 PUT. */
export function parseCoords(form: FormData): { lat: number | null; lng: number | null } {
  const latRaw = form.get("lat");
  const lngRaw = form.get("lng");
  const lat = typeof latRaw === "string" && latRaw.trim() ? Number(latRaw) : null;
  const lng = typeof lngRaw === "string" && lngRaw.trim() ? Number(lngRaw) : null;
  return {
    lat: lat != null && Number.isFinite(lat) ? lat : null,
    lng: lng != null && Number.isFinite(lng) ? lng : null,
  };
}

export function friendlyDbError(err: unknown) {
  console.error("[hub:db]", err instanceof Error ? err.message : err);
  const message = err instanceof Error ? err.message : String(err);
  return `Supabase save failed: ${message}`;
}
