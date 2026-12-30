import { createCustomInvoice, listCustomInvoices } from "@/lib/studio/custom-invoices";
import { readBody, text, withAdmin } from "@/lib/studio/route";
import { fail, ok } from "@/lib/studio/server-config";

export async function GET(request: Request) {
  return withAdmin("promos_orders", async ({ admin }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get("status");
    const [invoices, bookingsRes] = await Promise.all([
      listCustomInvoices(admin, status),
      admin
        .from("bookings")
        .select("id,client_name,client_email,project_title,package_name,status,created_at")
        .order("created_at", { ascending: false })
        .limit(60),
    ]);
    const bookings = (bookingsRes.data ?? [])
      .filter((row) => String(row.status ?? "").toLowerCase() !== "cancelled")
      .map((row) => ({
        id: String(row.id),
        clientName: String(row.client_name ?? ""),
        clientEmail: String(row.client_email ?? ""),
        projectTitle: String(row.project_title ?? ""),
        packageName: String(row.package_name ?? ""),
        status: String(row.status ?? ""),
        createdAt: String(row.created_at ?? ""),
      }));
    return ok({ invoices, bookings });
  });
}

export async function POST(request: Request) {
  return withAdmin("promos_orders", async ({ admin, profile }) => {
    const body = await readBody(request);
    const rawTotalCents =
      body.totalCents != null
        ? Math.round(Number(body.totalCents))
        : body.totalDollars != null
          ? Math.round(Number(body.totalDollars) * 100)
          : NaN;
    const paymentMode = body.paymentMode === "full" ? "full" : body.paymentMode === "deposit" ? "deposit" : null;
    if (!paymentMode) return fail("Choose either 50% deposit or pay in full.", 400);

    const result = await createCustomInvoice({
      admin,
      actor: { id: profile.id, email: profile.email, role: profile.role },
      request,
      data: {
        clientName: text(body.clientName, 120),
        clientEmail: text(body.clientEmail, 200),
        title: text(body.title, 160),
        description: text(body.description, 1000),
        totalCents: rawTotalCents,
        paymentMode,
        notes: text(body.notes, 1500),
        dueDate: text(body.dueDate, 20) || null,
        turnaroundNote: text(body.turnaroundNote, 160),
        serviceId: text(body.serviceId, 80) || null,
        linkedBookingId: text(body.linkedBookingId, 60) || null,
      },
    });
    if (!result.ok) return fail(result.error, result.status);
    return ok({
      invoice: result.invoice,
      emailSent: result.emailSent,
      emailStubbed: result.emailStubbed,
    });
  });
}
