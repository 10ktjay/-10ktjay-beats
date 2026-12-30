import { getOrder } from "@/lib/studio/orders";
import { withAdmin, type IdCtx } from "@/lib/studio/route";
import { fail, NO_STORE } from "@/lib/studio/server-config";
import { signDeliveryUrl } from "@/lib/studio/storage";

export async function GET(request: Request, ctx: IdCtx) {
  return withAdmin("promos_orders", async ({ admin }) => {
    const order = await getOrder(admin, (await ctx.params).id);
    const kind = new URL(request.url).searchParams.get("kind") === "final" ? "final" : "preview";
    const key = kind === "final" ? order?.final_file_key : order?.preview_file_key;
    if (!order || !key) return fail("File not found.", 404);
    const url = await signDeliveryUrl(key, kind, kind === "final" ? order.final_file_name || key : key);
    if (!url) return fail("Storage unavailable.", 503);
    return new Response(null, { status: 302, headers: { ...NO_STORE, Location: url } });
  });
}
