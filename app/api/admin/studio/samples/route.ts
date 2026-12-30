import { createPresignedPutUpload } from "@/lib/r2";
import { readBody, text, withAdmin } from "@/lib/studio/route";
import { fail, ok } from "@/lib/studio/server-config";
import { deliveryContentType } from "@/lib/studio/storage";

/** Public podcast Before/After samples. */
export async function POST(request: Request) {
  return withAdmin(["media_previews", "pricing_edit"], async () => {
    const body = await readBody(request);
    const filename = text(body.filename, 200);
    const size = Number(body.size);
    const contentType = deliveryContentType("preview", filename);
    if (!contentType?.startsWith("audio/")) return fail("Upload an audio file (MP3, WAV, M4A, OGG, or FLAC).");
    if (!(size > 0 && size <= 80 * 1024 * 1024)) return fail("Samples must be 80 MB or smaller.");
    const result = await createPresignedPutUpload({ folder: "previews", filename, contentType, contentLength: size });
    if (!result.ok || !result.publicUrl) return fail(result.ok ? "Upload unavailable." : result.error, 503);
    return ok({ uploadUrl: result.uploadUrl, contentType, url: result.publicUrl });
  });
}
