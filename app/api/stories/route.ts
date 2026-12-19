import { buildAttestation } from "@/lib/attestation";
import { geocodeLocation } from "@/lib/geocode";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

export async function GET() {
  const client = (await createClientOrNull()) ?? createAdminClient();
  if (!client) return Response.json({ ok: true, stories: [] });

  const { data, error } = await client
    .from("anonymous_stories")
    .select("id,story_text,location_text,lat,lng,author_name,show_name,status,created_at")
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(80);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, stories: data ?? [] });
}

export async function POST(request: Request) {
  const banned = await requireUserNotBanned();
  if (!banned.ok) return Response.json({ ok: false, error: banned.error }, { status: banned.status });

  const body = (await request.json().catch(() => null)) as {
    storyText?: string;
    locationText?: string;
    showName?: boolean;
    authorName?: string;
  } | null;

  const storyText = body?.storyText?.trim() ?? "";
  const locationText = body?.locationText?.trim() ?? "";
  const showName = Boolean(body?.showName);
  const authorName = showName ? body?.authorName?.trim() || null : null;

  if (storyText.length < 20) {
    return Response.json({ ok: false, error: "Story needs at least 20 characters." }, { status: 400 });
  }
  if (locationText.length < 2) {
    return Response.json({ ok: false, error: "Add a city and state/country (no street address)." }, { status: 400 });
  }
  if (showName && (!authorName || authorName.length < 2)) {
    return Response.json({ ok: false, error: "Add a name/alias or uncheck include name." }, { status: 400 });
  }

  const coords = await geocodeLocation(locationText);
  const subject =
    ("userId" in banned && banned.userId) ||
    ("email" in banned && banned.email) ||
    "anonymous";
  const attestation = buildAttestation({
    emailOrUserId: String(subject),
    filenameOrUrl: `story:${locationText}`,
    consentGranted: true,
  });

  const admin = createAdminClient();
  const client = admin ?? (await createClientOrNull());
  if (!client) return Response.json({ ok: false, error: "Database unavailable." }, { status: 503 });

  const { data, error } = await client
    .from("anonymous_stories")
    .insert({
      story_text: storyText,
      location_text: locationText,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      author_name: showName ? authorName : null,
      show_name: showName,
      status: "pending",
      attestation_hash: attestation.attestation_hash,
    })
    .select("id")
    .single();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({
    ok: true,
    id: data.id,
    message: "Story submitted for moderation. Approved stories appear on the map.",
  });
}
