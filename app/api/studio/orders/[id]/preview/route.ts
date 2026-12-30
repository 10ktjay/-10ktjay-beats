import { isActive, withOrder, type IdCtx } from "@/lib/studio/route";
import { fail, ok } from "@/lib/studio/server-config";
import { PREVIEW_TTL_SECONDS, signDeliveryUrl } from "@/lib/studio/storage";

export async function GET(request: Request, ctx: IdCtx) {
  return withOrder(request, ctx.params, async ({ order }) => {
    if (!isActive(order) || !order.preview_file_key) return fail("No preview is available.", 404);
    const url = await signDeliveryUrl(order.preview_file_key, "preview", order.preview_file_key);
    if (!url) return fail("Preview is unavailable right now.", 503);
    return ok({ url, expiresIn: PREVIEW_TTL_SECONDS });
  });
}
