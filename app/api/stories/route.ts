import { buildAttestation } from "@/lib/attestation";
import { geocodeLocation } from "@/lib/geocode";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { collectMediaFromForm, friendlyDbError, parseCoords } from "@/lib/media-upload";
import { validateExternalLink } from "@/lib/link-preview";
import { queueReceiptMessage, storyQueuePosition } from "@/lib/hub-queue";
import { connection } from "next/server";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import { withOptionalHiddenColumn } from "@/lib/hub-query";

const STORY_PUBLIC_COLS =
  "id,story_text,location_text,lat,lng,author_name,show_name,status,created_at,media_attachments,topic,completed_at";

export async function GET() {
  await connection();
  const client = createServiceRoleClient() ?? createAdminClient();
  if (!client) {
    return Response.json({ ok: false, error: "Database client unavailable.", stories: [] }, { status: 503 });
  }

  const result = await withOptionalHiddenColumn({
    withHidden: () =>
      client
        .from("anonymous_stories")
        .select(`${STORY_PUBLIC_COLS},is_hidden`)
        .eq("status", "approved")
        .or("is_hidden.is.null,is_hidden.eq.false")
        .order("created_at", { ascending: false })
        .limit(80),
    withoutHidden: () =>
      client
        .from("anonymous_stories")
        .select(STORY_PUBLIC_COLS)
        .eq("status", "approved")
        .order("created_at", { ascending: false })
        .limit(80),
  });

  if (result.error) {
    console.error("[stories:get]", result.error);
    return Response.json(
      { ok: false, error: result.error, stories: [] },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(
    {
      ok: true,
      stories: result.data,
      warnings: result.hideColumnMissing
        ? ["anonymous_stories.is_hidden missing — run submissions_hide_flag.sql"]
        : undefined,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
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
