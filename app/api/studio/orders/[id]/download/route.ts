import { orderPath } from "@/lib/studio/orders";
import { withOrder, type IdCtx } from "@/lib/studio/route";
import { fail, NO_STORE } from "@/lib/studio/server-config";
import { signDeliveryUrl } from "@/lib/studio/storage";

const redirect = (location: string) => new Response(null, { status: 302, headers: { ...NO_STORE, Location: location } });

export async function GET(request: Request, ctx: IdCtx) {
  return withOrder(request, ctx.params, async ({ order, token }) => {
    if (order.payment_status !== "paid_in_full") return fail("Final files unlock after the balance is paid in full.", 402);
    if (!order.final_file_key) return redirect(orderPath(order.order_id, token));
    const url = await signDeliveryUrl(order.final_file_key, "final", order.final_file_name || order.final_file_key);
    if (!url) return fail("Download is unavailable right now.", 503);
    return redirect(url);
  });
}
