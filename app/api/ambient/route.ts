import { connection } from "next/server";
import { writeAuditLog } from "@/lib/audit-log";
import { isAdminOrOwner } from "@/lib/auth/permissions";
import { requireAdminSession } from "@/lib/auth/require-admin";
import { clampAmbientVolume } from "@/lib/ambient-bed";
import { loadAmbientPlaybackPrefs } from "@/lib/ambient-site-server";
import { loadSettings } from "@/lib/owner-cms-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidateStorefront } from "@/lib/revalidate-storefront";

async function requireAmbientAdmin() {
  const auth = await requireAdminSession();
  if (!auth.ok) return auth;
  if (!isAdminOrOwner({ role: auth.profile.role })) {
    return { ok: false as const, status: 403, error: "Admin or owner access required." };
  }
  return auth;
}

export async function GET() {
  await connection();
  const auth = await requireAmbientAdmin();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
  const prefs = await loadAmbientPlaybackPrefs();
  return Response.json({ ok: true, enabled: prefs.enabled, volume: prefs.volume });
}

export async function PATCH(request: Request) {
  await connection();
  const auth = await requireAmbientAdmin();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as
    | { enabled?: unknown; volume?: unknown }
    | null;
  if (!body || (body.enabled === undefined && body.volume === undefined)) {
    return Response.json({ ok: false, error: "Send enabled and/or volume." }, { status: 400 });
  }
  if (body.enabled !== undefined && typeof body.enabled !== "boolean") {
    return Response.json({ ok: false, error: "enabled must be a boolean." }, { status: 400 });
  }
  if (body.volume !== undefined && !Number.isFinite(Number(body.volume))) {
    return Response.json({ ok: false, error: "volume must be a number." }, { status: 400 });
  }

  const current = await loadSettings(admin);
  const next = {
    ...current,
    ambient_enabled: body.enabled === undefined ? current.ambient_enabled : body.enabled,
    ambient_volume:
      body.volume === undefined ? current.ambient_volume : clampAmbientVolume(Number(body.volume)),
  };

  const { error } = await admin
    .from("site_settings")
    .upsert({ id: "main", settings: next, updated_at: new Date().toISOString() });
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  await writeAuditLog({
    actor: auth.profile,
    action: "ambient.update",
    targetType: "site_settings",
    targetId: "main",
    before: { ambient_enabled: current.ambient_enabled, ambient_volume: current.ambient_volume },
    after: { ambient_enabled: next.ambient_enabled, ambient_volume: next.ambient_volume },
    request,
  });
  revalidateStorefront();
  return Response.json({
    ok: true,
    enabled: next.ambient_enabled,
    volume: next.ambient_volume,
  });
}
