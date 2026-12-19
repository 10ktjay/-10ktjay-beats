import { buildAttestation } from "@/lib/attestation";
import { geocodeLocation } from "@/lib/geocode";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { collectMediaFromForm, friendlyDbError, parseCoords } from "@/lib/media-upload";
import { validateExternalLink } from "@/lib/link-preview";
import { queueReceiptMessage, storyQueuePosition } from "@/lib/hub-queue";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const client = createAdminClient();
  if (!client) return Response.json({ ok: true, stories: [] });

  const { data, error } = await client
    .from("anonymous_stories")
    .select(
      "id,story_text,location_text,lat,lng,author_name,show_name,status,created_at,media_attachments,topic,completed_at",
    )
    .eq("status", "approved")
    .eq("is_hidden", false)
    .order("created_at", { ascending: false })
    .limit(80);

  if (error) {
    console.error("[stories:get]", error.message);
    return Response.json({ ok: true, stories: [] });
  }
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
  let lat: number | null = null;
  let lng: number | null = null;
  let media: Awaited<ReturnType<typeof collectMediaFromForm>>["media"] = [];

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    storyText = String(form.get("storyText") ?? "").trim();
    locationText = String(form.get("locationText") ?? form.get("location") ?? "").trim();
    showName = String(form.get("showName") ?? "") === "true";
    authorName = showName ? String(form.get("authorName") ?? "").trim() || null : null;
    rightsCleared = String(form.get("rightsCleared") ?? "") === "true";
    topic = String(form.get("topic") ?? "Story").trim() || "Story";
    const coords = parseCoords(form);
    lat = coords.lat;
    lng = coords.lng;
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
      lat?: number;
      lng?: number;
    } | null;
    storyText = body?.storyText?.trim() ?? "";
    locationText = body?.locationText?.trim() ?? "";
    showName = Boolean(body?.showName);
    authorName = showName ? body?.authorName?.trim() || null : null;
    rightsCleared = Boolean(body?.rightsCleared);
    topic = body?.topic?.trim() || "Story";
    lat = body?.lat ?? null;
    lng = body?.lng ?? null;
    if (body?.externalLink?.trim()) {
      const preview = validateExternalLink(body.externalLink);
      if (!preview.ok) return Response.json({ ok: false, error: preview.error }, { status: 400 });
      media = [{ type: "link", url: preview.url, name: preview.platform }];
    }
  }

  if (!storyText) {
    return Response.json({ ok: false, error: "Add your story." }, { status: 400 });
  }
  if (showName && !authorName) {
    return Response.json({ ok: false, error: "Add a name/alias or uncheck include name." }, { status: 400 });
  }
  if (media.length > 0 && !rightsCleared) {
    return Response.json({ ok: false, error: "Confirm rights for uploaded media or links." }, { status: 400 });
  }

  const coords =
    lat != null && lng != null
      ? { lat, lng }
      : locationText
        ? await geocodeLocation(locationText)
        : null;
  const subject =
    ("userId" in banned && banned.userId) || ("email" in banned && banned.email) || "anonymous";
  const attestation = buildAttestation({
    emailOrUserId: String(subject),
    filenameOrUrl: media[0]?.url || `story:${locationText || "anon"}`,
    consentGranted: media.length === 0 ? true : rightsCleared,
  });

  const admin = createAdminClient();
  if (!admin) {
    return Response.json({ ok: false, error: "Studio desk is temporarily unavailable. Try again soon." }, { status: 503 });
  }

  const { data, error } = await admin
    .from("anonymous_stories")
    .insert({
      story_text: storyText,
      location_text: locationText || "Unspecified",
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      author_name: showName ? authorName : null,
      show_name: showName,
      status: "pending",
      attestation_hash: attestation.attestation_hash,
      media_attachments: media,
      topic,
    })
    .select("id,created_at")
    .single();

  if (error) {
    return Response.json({ ok: false, error: friendlyDbError(error) }, { status: 500 });
  }

  const queuePosition = await storyQueuePosition(admin, data.created_at);
  const receipt = queueReceiptMessage("Story", queuePosition, String(data.id));

  return Response.json({
    ok: true,
    id: data.id,
    queuePosition,
    receipt,
    message: `Story submitted for moderation. ${receipt}. Approved stories appear on the map.`,
  });
}
