import { isMeetingPlatform } from "@/lib/studio/config";
import { getViewer, loadPrefs } from "@/lib/studio/orders";
import { guarded, readBody, text } from "@/lib/studio/route";
import { fail, ok } from "@/lib/studio/server-config";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export async function PUT(request: Request) {
  return guarded("prefs", async () => {
    const admin = createServiceRoleClient();
    if (!admin) return fail("Unavailable right now.", 503);
    const viewer = await getViewer(admin);
    if (!viewer) return fail("Sign in required.", 401);
    const body = await readBody(request);
    const { error } = await admin.from("studio_client_prefs").upsert(
      {
        user_id: viewer.userId,
        contact_name: text(body.contactName, 120) || null,
        phone: text(body.phone, 40) || null,
        preferred_platform: isMeetingPlatform(body.preferredPlatform) ? body.preferredPlatform : null,
        email_reminders: body.emailReminders !== false,
        email_revision_replies: body.emailRevisionReplies !== false,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (error) throw new Error(error.message);
    return ok({ prefs: await loadPrefs(admin, viewer.userId) });
  });
}
