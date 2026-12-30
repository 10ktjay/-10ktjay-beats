import { connection } from "next/server";
import { getViewer, loadPrefs } from "@/lib/studio/orders";
import { guarded } from "@/lib/studio/route";
import { ok } from "@/lib/studio/server-config";
import { createServiceRoleClient } from "@/lib/supabase/admin";

/** Prefill for the booking form. */
export async function GET() {
  await connection();
  return guarded("me", async () => {
    const admin = createServiceRoleClient();
    const viewer = admin ? await getViewer(admin) : null;
    if (!admin || !viewer) return ok({ me: null });
    const [prefs, { data }] = await Promise.all([
      loadPrefs(admin, viewer.userId),
      admin.from("profiles").select("first_name,last_name,display_name").eq("id", viewer.userId).maybeSingle(),
    ]);
    const legal = [data?.first_name, data?.last_name].filter(Boolean).join(" ").trim();
    return ok({
      me: { name: prefs.contactName || legal || String(data?.display_name ?? ""), email: viewer.email, platform: prefs.preferredPlatform },
    });
  });
}
