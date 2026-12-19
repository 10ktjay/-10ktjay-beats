import { buildAttestation } from "@/lib/attestation";
import { geocodeLocation } from "@/lib/geocode";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { collectMediaFromForm } from "@/lib/media-upload";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

export async function GET() {
  const client = (await createClientOrNull()) ?? createAdminClient();
  if (!client) return Response.json({ ok: true, stories: [] });

  const { data, error } = await client
    .from("anonymous_stories")
    .select(
      "id,story_text,location_text,lat,lng,author_name,show_name,status,created_at,media_attachments,topic",
    )
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(80);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, stories: data ?? [] });
}

export async function POST(request: Request) {
  const banned = await requireUserNotBanned();
  if (!banned.ok) return Response.json({ ok: false, error: banned.error }, { status: banned.status });

  const contentType = request.headers.get("content-type") || "";
  let storyText = "";
  let locationText = "";
  let showName = false;
  let authorName: string | null = null;
  let rightsCleared = false;
  let topic = "Story";
  let media: Awaited<ReturnType<typeof collectMediaFromForm>>["media"] = [];

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    storyText = String(form.get("storyText") ?? "").trim();
    locationText = String(form.get("locationText") ?? "").trim();
    showName = String(form.get("showName") ?? "") === "true";
    authorName = showName ? String(form.get("authorName") ?? "").trim() || null : null;
    rightsCleared = String(form.get("rightsCleared") ?? "") === "true";
    topic = String(form.get("topic") ?? "Story").trim() || "Story";
    const collected = await collectMediaFromForm(form, "misc");
    if (collected.error) return Response.json({ ok: false, error: collected.error }, { status: 400 });
    media = collected.media;
  } else {
    const body = (await request.json().catch(() => null)) as {
      storyText?: string;
      locationText?: string;
      showName?: boolean;
      authorName?: string;
      rightsCleared?: boolean;
      topic?: string;
      externalLink?: string;
    } | null;
    storyText = body?.storyText?.trim() ?? "";
    locationText = body?.locationText?.trim() ?? "";
    showName = Boolean(body?.showName);
    authorName = showName ? body?.authorName?.trim() || null : null;
    rightsCleared = Boolean(body?.rightsCleared);
    topic = body?.topic?.trim() || "Story";
    if (body?.externalLink?.trim()) {
      media = [{ type: "link", url: body.externalLink.trim(), name: "External link" }];
    }
  }

  if (storyText.length < 20) {
    return Response.json({ ok: false, error: "Story needs at least 20 characters." }, { status: 400 });
  }
  if (locationText.length < 2) {
    return Response.json({ ok: false, error: "Add a city and state/country (no street address)." }, { status: 400 });
  }
  if (showName && (!authorName || authorName.length < 2)) {
    return Response.json({ ok: false, error: "Add a name/alias or uncheck include name." }, { status: 400 });
  }
  if (media.length > 0 && !rightsCleared) {
    return Response.json({ ok: false, error: "Confirm rights for uploaded media or links." }, { status: 400 });
  }

  const coords = await geocodeLocation(locationText);
  const subject =
    ("userId" in banned && banned.userId) || ("email" in banned && banned.email) || "anonymous";
  const attestation = buildAttestation({
    emailOrUserId: String(subject),
    filenameOrUrl: media[0]?.url || `story:${locationText}`,
    consentGranted: media.length === 0 ? true : rightsCleared,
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
      media_attachments: media,
      topic,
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
