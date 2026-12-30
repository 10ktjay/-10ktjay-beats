import { connection } from "next/server";
import { readFreeMasterClaim } from "@/lib/instant-master-jobs";
import { claimGuestOrders, getViewer, loadPrefs, loadRelated, toOrderView } from "@/lib/studio/orders";
import { guarded } from "@/lib/studio/route";
import { loadStudioConfig, ok } from "@/lib/studio/server-config";
import type { HubData, StudioOrderRow } from "@/lib/studio/types";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export async function GET() {
  await connection();
  return guarded("hub", async () => {
    const admin = createServiceRoleClient();
    const [config, viewer] = await Promise.all([loadStudioConfig(admin), admin ? getViewer(admin) : null]);
    const hub: HubData = { orders: [], viewer: { signedIn: false, verified: false, email: "" }, prefs: null, perks: null, policy: config.policy };
    if (!admin || !viewer) return ok({ hub });

    await claimGuestOrders(admin, viewer);
    const [orders, prefs] = await Promise.all([
      admin.from("studio_orders").select("*").eq("user_id", viewer.userId).order("created_at", { ascending: false }).limit(100),
      loadPrefs(admin, viewer.userId),
    ]);
    if (orders.error) throw new Error(orders.error.message);
    const rows = (orders.data ?? []) as StudioOrderRow[];
    const related = await loadRelated(admin, rows.map((row) => row.order_id));

    let perks: HubData["perks"] = null;
    if (viewer.verified) {
      const [sub, claim] = await Promise.all([
        admin.from("subscribers").select("unsubscribed").eq("email", viewer.email).maybeSingle(),
        readFreeMasterClaim(viewer.email),
      ]);
      perks = {
        newsletter: !sub.data ? "none" : sub.data.unsubscribed ? "unsubscribed" : "subscribed",
        aiMaster: !claim ? "none" : claim.status === "granted" || claim.status === "failed" ? "available" : "used",
      };
    }
    return ok({
      hub: {
        ...hub,
        orders: rows.map((row) => toOrderView(row, related, null)),
        viewer: { signedIn: true, verified: viewer.verified, email: viewer.email },
        prefs,
        perks,
      } satisfies HubData,
    });
  });
}
