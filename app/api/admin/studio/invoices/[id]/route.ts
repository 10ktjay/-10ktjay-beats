import { cancelCustomInvoice, resendCustomInvoice } from "@/lib/studio/custom-invoices";
import { readBody, text, withAdmin, type IdCtx } from "@/lib/studio/route";
import { fail, ok } from "@/lib/studio/server-config";

export async function POST(request: Request, ctx: IdCtx) {
  return withAdmin("promos_orders", async ({ admin, profile }) => {
    const { id } = await ctx.params;
    const body = await readBody(request);
    const action = text(body.action, 40);
    const actor = { id: profile.id, email: profile.email, role: profile.role };

    if (action === "resend") {
      const result = await resendCustomInvoice({ admin, actor, request, invoiceId: id });
      if (!result.ok) return fail(result.error, result.status);
      return ok({
        invoice: result.invoice,
        emailSent: result.emailSent,
        emailStubbed: result.emailStubbed,
      });
    }

    if (action === "cancel") {
      const result = await cancelCustomInvoice({
        admin,
        actor,
        request,
        invoiceId: id,
        reason: text(body.reason, 400),
      });
      if (!result.ok) return fail(result.error, result.status);
      return ok({ invoice: result.invoice });
    }

    return fail("Unknown invoice action. Use 'resend' or 'cancel'.", 400);
  });
}
