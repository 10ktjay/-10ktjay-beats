import { getViewer } from "@/lib/studio/orders";
import { clientView, withOrder, type IdCtx } from "@/lib/studio/route";
import { loadStudioConfig, ok } from "@/lib/studio/server-config";

export async function GET(request: Request, ctx: IdCtx) {
  return withOrder(request, ctx.params, async ({ admin, order, token, viewer }) => {
    const [view, config, who] = await Promise.all([clientView(admin, order, token), loadStudioConfig(admin), viewer ?? getViewer(admin)]);
    return ok({ order: view, policy: config.policy, signedIn: Boolean(who), owned: Boolean(who && order.user_id === who.userId) });
  });
}
