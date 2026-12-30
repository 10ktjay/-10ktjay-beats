import { connection } from "next/server";
import { buildIcs } from "@/lib/studio/calendar";
import { orderEvent } from "@/lib/studio/orders";
import { withOrder } from "@/lib/studio/route";
import { fail, loadStudioConfig, NO_STORE } from "@/lib/studio/server-config";

export async function GET(request: Request) {
  await connection();
  const id = new URL(request.url).searchParams.get("order") || "";
  return withOrder(request, id, async ({ admin, order }) => {
    const event = orderEvent(order);
    if (!event || order.payment_status === "pending") return fail("This booking has no scheduled session.", 404);
    const config = await loadStudioConfig(admin);
    const ics = buildIcs({ ...event, organizer: config.contactEmail, attendee: order.client_email });
    return new Response(ics, {
      headers: {
        ...NO_STORE,
        "Content-Type": `text/calendar; charset=utf-8; method=${event.cancelled ? "CANCEL" : "PUBLISH"}`,
        "Content-Disposition": `attachment; filename="10k-session-${order.order_id.slice(0, 8)}${event.cancelled ? "-cancelled" : ""}.ics"`,
      },
    });
  });
}
