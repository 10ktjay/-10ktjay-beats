import { requireSubmissionOwnerClient } from "@/lib/auth/require-submission-owner";
import { resolveLocationCoords } from "@/lib/geocode";
import { hubTableForKind, parseHubKind } from "@/lib/hub";

/**
 * Toggle or set is_hidden on a hub submission (Master Owner + service role).
 * Unhide aligns with Approve & Show: clear hide and geocode when coords are missing
 * so Queued / pending Atlanta rows can appear on /react without a full refresh dance.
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

  if (typeof nextHidden !== "boolean") {
    const { data: current, error: readError } = await gate.admin
      .from(table)
      .select("id,is_hidden")
      .eq("id", id)
      .maybeSingle();
    if (readError) {
      console.error("[submissions:visibility:read]", readError.message);
      return Response.json(
        {
          ok: false,
          error:
            readError.message.includes("is_hidden")
              ? "Missing is_hidden column. Run the submissions_hide_flag SQL migration in Supabase."
              : "Could not read submission visibility.",
        },
        { status: 500 },
      );
    }
    if (!current) {
      return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
    }
    nextHidden = !Boolean(current.is_hidden);
  }

  const locationSelect =
    table === "reactions" ? "id,is_hidden,status,completed_at,location,location_text,lat,lng" : "id,is_hidden,status,completed_at,location_text,lat,lng";

  const { data: existing, error: existingError } = await gate.admin
    .from(table)
    .select(locationSelect)
    .eq("id", id)
    .maybeSingle();
  if (existingError) {
    console.error("[submissions:visibility:existing]", existingError.message);
    return Response.json({ ok: false, error: "Could not read submission." }, { status: 500 });
  }
  if (!existing) {
    return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
  }

  const patch: Record<string, unknown> = { is_hidden: nextHidden };

  // When showing again, geocode like Approve & Show so the public map gets a pin.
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

  // Only flip visibility (+ optional geocode) — never touch status / completed_at.
  const { data, error } = await gate.admin
    .from(table)
    .update(patch)
    .eq("id", id)
    .select("id,is_hidden,status,completed_at,lat,lng")
    .maybeSingle();

  if (error) {
    console.error("[submissions:visibility]", error.message);
    return Response.json(
      {
        ok: false,
        error:
          error.message.includes("is_hidden")
            ? "Missing is_hidden column. Run the submissions_hide_flag SQL migration in Supabase."
            : "Could not update visibility. Try again.",
      },
      { status: 500 },
    );
  }

  if (!data) {
    return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
  }

  return Response.json({
    ok: true,
    id: data.id,
    kind,
    isHidden: Boolean(data.is_hidden),
    status: data.status ?? null,
    completedAt: data.completed_at ?? null,
    lat: data.lat ?? null,
    lng: data.lng ?? null,
    actor: gate.profile.email,
  });
}
