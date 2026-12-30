import type { SupabaseClient } from "@supabase/supabase-js";
import { writeAuditLog } from "@/lib/audit-log";
import { isOwnerAccount } from "@/lib/auth/permissions";
import type { AdminProfile } from "@/lib/auth/require-admin";
import { isEmail } from "@/lib/format";
import { loadPromos } from "@/lib/owner-cms-server";
import { revalidateStorefront } from "@/lib/revalidate-storefront";
import { CONFIG_ACCESS, STUDIO_ADMIN_PERMISSIONS } from "@/lib/studio/admin-access";
import { addonPrice, normalizeStudioConfig, type StudioConfig } from "@/lib/studio/config";
import { can, readBody, withAdmin } from "@/lib/studio/route";
import { fail, ok, saveStudioConfig } from "@/lib/studio/server-config";

const KEYS = Object.keys(CONFIG_ACCESS) as Array<keyof StudioConfig>;

function editable(profile: AdminProfile) {
  if (isOwnerAccount(profile)) return KEYS;
  return KEYS.filter((key) => CONFIG_ACCESS[key].some((perm) => can(profile, perm)));
}

function scoped(config: StudioConfig, profile: AdminProfile) {
  const allowed = new Set(editable(profile));
  const out: Partial<StudioConfig> = {};
  for (const key of KEYS) {
    if (allowed.has(key) || (key === "addons" && can(profile, "pricing_view"))) Object.assign(out, { [key]: config[key] });
  }
  return out;
}

async function load(admin: SupabaseClient) {
  const { data, error } = await admin.from("studio_booking_settings").select("config").eq("id", "main").maybeSingle();
  if (error) throw new Error(error.message);
  return normalizeStudioConfig(data?.config ?? {});
}

export async function GET() {
  return withAdmin(STUDIO_ADMIN_PERMISSIONS, async ({ admin, profile }) => {
    const config = await load(admin);
    return ok({
      config: scoped(config, profile),
      editable: editable(profile),
      perms: STUDIO_ADMIN_PERMISSIONS.filter((perm) => can(profile, perm)),
      promos: can(profile, "promos_orders") ? await loadPromos(admin) : [],
    });
  });
}

export async function PATCH(request: Request) {
  return withAdmin(STUDIO_ADMIN_PERMISSIONS, async ({ admin, profile }) => {
    const patch = ((await readBody(request)).config ?? {}) as Record<string, unknown>;
    const keys = KEYS.filter((key) => key in patch);
    if (!keys.length) return fail("Nothing to save.");
    const allowed = editable(profile);
    if (keys.some((key) => !allowed.includes(key))) return fail("Missing permission.", 403);

    for (const key of ["contactEmail", "supportEmail", "ownerNotifyEmail"] as const) {
      const value = typeof patch[key] === "string" ? (patch[key] as string).trim() : "";
      if (key in patch && !isEmail(value) && !(key === "ownerNotifyEmail" && !value)) return fail("Enter a valid email address.");
    }
    if ("addons" in patch) {
      const ai = ((patch.addons ?? {}) as Record<string, { price?: unknown; salePrice?: unknown }>)["ai-master"];
      if (ai && !(Number(ai.price) >= 1)) return fail("Instant AI Master must cost at least $1.");
      if (ai && ai.salePrice != null && ai.salePrice !== "" && !(Number(ai.salePrice) >= 1)) return fail("Instant AI Master sale price must be at least $1.");
    }

    const before = await load(admin);
    const next = normalizeStudioConfig({ ...before, ...Object.fromEntries(keys.map((key) => [key, patch[key]])) });
    await saveStudioConfig(admin, next);

    // Keep the cart add-on price in step with the standalone price.
    const aiPrice = addonPrice(next.addons["ai-master"]);
    if ("addons" in patch && aiPrice !== addonPrice(before.addons["ai-master"])) {
      const { data } = await admin.from("site_settings").select("settings").eq("id", "main").maybeSingle();
      if (data) {
        const { error } = await admin
          .from("site_settings")
          .update({ settings: { ...(data.settings ?? {}), mastering_addon: aiPrice }, updated_at: new Date().toISOString() })
          .eq("id", "main");
        if (error) throw new Error(error.message);
      }
    }
    await writeAuditLog({
      actor: profile,
      action: "studio.config.update",
      targetType: "studio_booking_settings",
      targetId: keys.join(","),
      before: Object.fromEntries(keys.map((key) => [key, before[key]])),
      after: Object.fromEntries(keys.map((key) => [key, next[key]])),
      request,
    });
    revalidateStorefront();
    return ok({ config: scoped(next, profile) });
  });
}
