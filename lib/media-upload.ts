import { uploadToR2, type R2Folder } from "@/lib/r2";
import type { MediaAttachment } from "@/lib/hub";
import { validateExternalLink } from "@/lib/link-preview";
import { classifySafeUpload } from "@/lib/safe-upload";

const MAX_FILE = 80 * 1024 * 1024;

export async function collectMediaFromForm(
  form: FormData,
  folder: R2Folder = "misc",
): Promise<{ media: MediaAttachment[]; error?: string }> {
  const media: MediaAttachment[] = [];
  const link = typeof form.get("externalLink") === "string" ? String(form.get("externalLink")).trim() : "";
  if (link) {
    const preview = validateExternalLink(link);
    if (!preview.ok) return { media: [], error: preview.error };
    media.push({ type: "link", url: preview.url, name: preview.platform });
  }

  const files = form.getAll("media").filter((item): item is File => item instanceof File && item.size > 0);
  for (const file of files) {
    if (file.size > MAX_FILE) {
      return { media: [], error: `${file.name} is over 80 MB. Paste a streaming link instead.` };
    }
    const classified = classifySafeUpload(file);
    if (!classified.ok) return { media: [], error: classified.error };

    const uploaded = await uploadToR2(file, folder);
    if (!uploaded.ok) {
      return { media: [], error: "Upload failed. Try again or paste a link instead." };
    }
    if (!uploaded.stubbed && !uploaded.url) {
      return {
        media: [],
        error: "Upload saved but no public URL is configured. Paste a link, or ask the studio to finish R2 setup.",
      };
    }
    media.push({
      type: classified.kind,
      url: uploaded.url || `r2://${uploaded.key}`,
      r2_key: uploaded.key,
      mime: classified.contentType,
      name: file.name,
    });
  }

  return { media };
}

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
  return "Couldn’t save that right now. Please try again in a moment.";
}
