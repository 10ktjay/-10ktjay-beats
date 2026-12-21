import { requireAdminSession } from "@/lib/auth/require-admin";
import { resolveLocationCoords } from "@/lib/geocode";
import { createAdminClient, createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { hubTableForKind, parseHubKind, type HubKind } from "@/lib/hub";

type MissingRow = {
  id: string;
  location?: string | null;
  location_text?: string | null;
  lat?: number | null;
  lng?: number | null;
};

/**
 * Backfill / re-geocode hub rows that have city/state text but missing lat/lng.
 * Body (optional): { id?, kind?, force? } — omit id to process a batch of missing rows.
 */
export async function POST(request: Request) {
  const auth = await requireAdminSession("moderation_users");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  if (!hasServiceRoleKey()) {
    return Response.json(
      { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY missing — cannot geocode under RLS." },
      { status: 503 },
    );
  }

  const admin = createServiceRoleClient() ?? createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    kind?: string;
    force?: boolean;
    limit?: number;
  } | null;

  const force = Boolean(body?.force);
  const limit = Math.min(Math.max(Number(body?.limit) || 40, 1), 80);
  const singleId = body?.id?.trim();
  const singleKind = parseHubKind(body?.kind);

  const updated: Array<{ kind: HubKind; id: string; lat: number; lng: number; locationText: string }> = [];
  const skipped: Array<{ kind: HubKind; id: string; reason: string }> = [];
  const errors: string[] = [];
  let nominatimCalls = 0;

  const kinds: HubKind[] = singleKind ? [singleKind] : ["reaction", "qa", "story"];

  for (const kind of kinds) {
    const loaded = await loadMissingRows(admin, kind, { singleId, force, limit });
    if (loaded.error) {
      errors.push(`${kind}: ${loaded.error}`);
      continue;
    }

    for (const row of loaded.rows) {
      if (!singleId && !force && row.lat != null && row.lng != null) continue;

      const locationText = String(
        (kind === "reaction" ? row.location_text || row.location : row.location_text) ?? "",
      ).trim();

      if (!locationText) {
        skipped.push({ kind, id: row.id, reason: "no location text" });
        continue;
      }

      const needsLookup = force || row.lat == null || row.lng == null;
      if (needsLookup && nominatimCalls > 0) await sleep(1100);

      const coords = await resolveLocationCoords({
        locationText,
        lat: force ? null : row.lat,
        lng: force ? null : row.lng,
      });
      if (needsLookup) nominatimCalls += 1;

      if (!coords) {
        skipped.push({ kind, id: row.id, reason: `geocode failed for "${locationText}"` });
        continue;
      }

      const table = hubTableForKind(kind);
      const { error: updateError } = await admin
        .from(table)
        .update({ lat: coords.lat, lng: coords.lng })
        .eq("id", row.id);

      if (updateError) {
        errors.push(`${kind}:${row.id}: ${updateError.message}`);
        continue;
      }

      updated.push({
        kind,
        id: row.id,
        lat: coords.lat,
        lng: coords.lng,
        locationText,
      });
    }
  }

  return Response.json({
    ok: errors.length === 0 || updated.length > 0,
    updated,
    skipped,
    errors: errors.length ? errors : undefined,
    count: updated.length,
  });
}

async function loadMissingRows(
  admin: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  kind: HubKind,
  opts: { singleId?: string; force: boolean; limit: number },
): Promise<{ rows: MissingRow[]; error?: string }> {
  if (kind === "reaction") {
    let query = admin.from("reactions").select("id,location,location_text,lat,lng").limit(opts.limit);
    if (opts.singleId) query = query.eq("id", opts.singleId);
    else if (!opts.force) query = query.or("lat.is.null,lng.is.null");
    const { data, error } = await query;
    if (error) return { rows: [], error: error.message };
    return { rows: (data as MissingRow[] | null) ?? [] };
  }

  if (kind === "qa") {
    let query = admin.from("qa_questions").select("id,location_text,lat,lng").limit(opts.limit);
    if (opts.singleId) query = query.eq("id", opts.singleId);
    else if (!opts.force) query = query.or("lat.is.null,lng.is.null");
    const { data, error } = await query;
    if (error) return { rows: [], error: error.message };
    return { rows: (data as MissingRow[] | null) ?? [] };
  }

  let query = admin.from("anonymous_stories").select("id,location_text,lat,lng").limit(opts.limit);
  if (opts.singleId) query = query.eq("id", opts.singleId);
  else if (!opts.force) query = query.or("lat.is.null,lng.is.null");
  const { data, error } = await query;
  if (error) return { rows: [], error: error.message };
  return { rows: (data as MissingRow[] | null) ?? [] };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
