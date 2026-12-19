import { uploadToR2, type R2Folder } from "@/lib/r2";
import type { MediaAttachment } from "@/lib/hub";
import { isHttpUrl } from "@/lib/format";

const MAX_FILE = 80 * 1024 * 1024;

function detectType(file: File): MediaAttachment["type"] | null {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (mime.startsWith("audio/") || /\.(mp3|wav|m4a|flac|aiff?)$/.test(name)) return "audio";
  if (mime.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/.test(name)) return "video";
  if (mime.startsWith("image/") || /\.(jpe?g|png|webp|gif)$/.test(name)) return "image";
  return null;
}

export async function collectMediaFromForm(
  form: FormData,
  folder: R2Folder = "misc",
): Promise<{ media: MediaAttachment[]; error?: string }> {
  const media: MediaAttachment[] = [];
  const link = typeof form.get("externalLink") === "string" ? String(form.get("externalLink")).trim() : "";
  if (link) {
    if (!isHttpUrl(link)) return { media: [], error: "External links need http:// or https://" };
    media.push({ type: "link", url: link, name: "External link" });
  }

  const files = form.getAll("media").filter((item): item is File => item instanceof File && item.size > 0);
  for (const file of files) {
    if (file.size > MAX_FILE) {
      return { media: [], error: `${file.name} is over 80 MB.` };
    }
    const type = detectType(file);
    if (!type) return { media: [], error: `Unsupported file type: ${file.name}` };
    const uploaded = await uploadToR2(file, folder);
    if (!uploaded.ok) return { media: [], error: uploaded.error };
    media.push({
      type,
      url: uploaded.url || `r2://${uploaded.key}`,
      r2_key: uploaded.key,
      mime: file.type || null,
      name: file.name,
    });
  }

  return { media };
}
