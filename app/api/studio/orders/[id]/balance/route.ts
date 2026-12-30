import { enforceRateLimit } from "@/lib/rate-limit";
import { createBalanceCheckout } from "@/lib/studio/fulfillment";
import { withOrder, type IdCtx } from "@/lib/studio/route";
import { fail, ok } from "@/lib/studio/server-config";

export async function POST(request: Request, ctx: IdCtx) {
  const limited = enforceRateLimit(request, "studio-balance", 12, 10 * 60 * 1000);
  if (limited) return limited;
  return withOrder(request, ctx.params, async ({ admin, order, token }) => {
    const result = await createBalanceCheckout(admin, order, token);
    return result.ok ? ok({ url: result.url }) : fail(result.error, result.status);
  });
}
