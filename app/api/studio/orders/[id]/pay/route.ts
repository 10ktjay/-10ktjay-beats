import { ensureClientCustomInvoiceCheckout } from "@/lib/studio/custom-invoices";
import { withOrder, type IdCtx } from "@/lib/studio/route";
import { fail, ok } from "@/lib/studio/server-config";

export async function POST(request: Request, ctx: IdCtx) {
  return withOrder(
    request,
    ctx.params,
    async ({ admin, order, token }) => {
      const result = await ensureClientCustomInvoiceCheckout(admin, order, token);
      if (!result.ok) return fail(result.error, result.status);
      return ok({ url: result.url });
    },
    "studio-invoice-pay",
  );
}
