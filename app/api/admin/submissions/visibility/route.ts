import { requireSubmissionOwnerClient } from "@/lib/auth/require-submission-owner";
import { writeAuditLog } from "@/lib/audit-log";
import { resolveLocationCoords } from "@/lib/geocode";
import { hubTableForKind, parseHubKind } from "@/lib/hub";
import { revalidateReactHub } from "@/lib/revalidate-storefront";
import { hidePatch, restorePatch } from "@/lib/visibility";

/**
 * Toggle or set is_hidden (+ hidden_at) on a hub submission.
 * Allowed for owner / admin / moderation_users. Soft visibility only —
 * never touches status / completed_at (admin queue stays independent).
 */
export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    id?: string;
    kind?: string;
    isHidden?: boolean;
  } | null;

  const id = body?.id?.trim();
  const kind = parseHubKind(body?.kind);
  if (!id || !kind) {
    return Response.json({ ok: false, error: "id and kind are required." }, { status: 400 });
  }

  const gate = await requireSubmissionOwnerClient();
  if (!gate.ok) {
    return Response.json({ ok: false, error: gate.error }, { status: gate.status });
  }

  const table = hubTableForKind(kind);
  let nextHidden = body?.isHidden;

  const locationSelect =
    table === "reactions"
      ? "id,is_hidden,hidden_at,deleted_at,status,completed_at,location,location_text,lat,lng"
      : "id,is_hidden,hidden_at,deleted_at,status,completed_at,location_text,lat,lng";

  const { data: existing, error: existingError } = await gate.admin
    .from(table)
    .select(locationSelect)
    .eq("id", id)
    .maybeSingle();

  if (existingError) {
    console.error("[submissions:visibility:existing]", existingError.message);
    const missing =
      /is_hidden|hidden_at|deleted_at/i.test(existingError.message)
        ? "Missing visibility columns. Run supabase/PASTE_REACT_MAP_VISIBILITY.sql in Supabase."
        : "Could not read submission.";
    return Response.json({ ok: false, error: missing }, { status: 500 });
  }
  if (!existing) {
    return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
  }
  if ((existing as { deleted_at?: string | null }).deleted_at) {
    return Response.json({ ok: false, error: "Submission was deleted." }, { status: 410 });
  }

  if (typeof nextHidden !== "boolean") {
    nextHidden = !(
      Boolean((existing as { is_hidden?: boolean | null }).is_hidden) ||
      Boolean((existing as { hidden_at?: string | null }).hidden_at)
    );
  }

  const patch: Record<string, unknown> = nextHidden ? hidePatch() : restorePatch();

  // When showing again, geocode so the public map gets a pin.
  if (nextHidden === false) {
    const row = existing as {
      location?: string | null;
      location_text?: string | null;
      lat?: number | null;
      lng?: number | null;
    };
    const locationText =
      table === "reactions"
        ? String(row.location_text || row.location || "").trim()
        : String(row.location_text || "").trim();
    const coords = await resolveLocationCoords({
      locationText,
      lat: row.lat ?? null,
      lng: row.lng ?? null,
    });
    if (coords) {
      patch.lat = coords.lat;
      patch.lng = coords.lng;
    }
  }

  const { data, error } = await gate.admin
    .from(table)
    .update(patch)
    .eq("id", id)
    .select("id,is_hidden,hidden_at,deleted_at,status,completed_at,lat,lng")
    .maybeSingle();

  if (error) {
    console.error("[submissions:visibility]", error.message);
    return Response.json(
      {
        ok: false,
        error:
          /is_hidden|hidden_at|deleted_at/i.test(error.message)
            ? "Missing visibility columns. Run supabase/PASTE_REACT_MAP_VISIBILITY.sql in Supabase."
            : "Could not update visibility. Try again.",
      },
      { status: 500 },
    );
  }

  if (!data) {
    return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
  }

  const isHidden = Boolean(data.is_hidden) || Boolean(data.hidden_at);

  await writeAuditLog({
    actor: {
      id: gate.profile.id,
      email: gate.profile.email,
      role: gate.profile.role,
    },
    action: isHidden ? "submission_hidden" : "submission_restored",
    targetType: table,
    targetId: id,
    before: {
      is_hidden: (existing as { is_hidden?: boolean | null }).is_hidden ?? null,
      hidden_at: (existing as { hidden_at?: string | null }).hidden_at ?? null,
    },
    after: {
      is_hidden: data.is_hidden ?? null,
      hidden_at: data.hidden_at ?? null,
      kind,
    },
    request,
  });

  revalidateReactHub();

  return Response.json({
    ok: true,
    id: data.id,
    kind,
    isHidden,
    status: data.status ?? null,
    completedAt: data.completed_at ?? null,
    lat: data.lat ?? null,
    lng: data.lng ?? null,
    actor: gate.profile.email,
  });
}
