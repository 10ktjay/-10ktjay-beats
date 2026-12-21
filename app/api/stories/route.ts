import { buildAttestation } from "@/lib/attestation";
import { enforceRateLimit } from "@/lib/rate-limit";
import { resolveLocationCoords } from "@/lib/geocode";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { friendlyDbError, parseCoordsFromBody, parseUploadedMedia } from "@/lib/media-upload";
import { queueReceiptMessage, storyQueuePosition } from "@/lib/hub-queue";
import { connection } from "next/server";
import { createAdminClient, createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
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

/**
 * JSON after optional direct R2 uploads:
 * { storyText, locationText, showName, authorName, rightsCleared, topic,
 *   externalLink?, lat?, lng?, media?: [...] }
 */
export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "stories", 8, 10 * 60 * 1000);
  if (limited) return limited;

  const banned = await requireUserNotBanned();
  if (!banned.ok) return Response.json({ ok: false, error: banned.error }, { status: banned.status });

  const body = (await request.json().catch(() => null)) as {
    storyText?: string;
    locationText?: string;
    location?: string;
    showName?: boolean;
    authorName?: string;
    rightsCleared?: boolean;
    topic?: string;
    externalLink?: string;
    lat?: number | null;
    lng?: number | null;
    media?: unknown;
  } | null;

  if (!body) {
    return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const storyText = String(body.storyText ?? "").trim();
  const locationText = String(body.locationText ?? body.location ?? "").trim();
  const showName = Boolean(body.showName);
  const authorName = showName ? String(body.authorName ?? "").trim() || null : null;
  const rightsCleared = Boolean(body.rightsCleared);
  const topic = String(body.topic ?? "Story").trim() || "Story";
  const coordsBody = parseCoordsFromBody(body);
  let lat = coordsBody.lat;
  let lng = coordsBody.lng;

  const collected = parseUploadedMedia(body.media, body.externalLink);
  if (collected.error) {
    return Response.json({ ok: false, error: collected.error }, { status: 400 });
  }
  const media = collected.media;

  if (!storyText) {
    return Response.json({ ok: false, error: "Add your story." }, { status: 400 });
  }
  if (showName && !authorName) {
    return Response.json({ ok: false, error: "Add a name/alias or uncheck include name." }, { status: 400 });
  }
  if (media.length > 0 && !rightsCleared) {
    return Response.json({ ok: false, error: "Confirm rights for uploaded media or links." }, { status: 400 });
  }

  const coords = await resolveLocationCoords({
    locationText,
    lat,
    lng,
  });
  const subject =
    ("userId" in banned && banned.userId) || ("email" in banned && banned.email) || "anonymous";
  const attestation = buildAttestation({
    emailOrUserId: String(subject),
    filenameOrUrl: media[0]?.url || `story:${locationText || "anon"}`,
    consentGranted: media.length === 0 ? true : rightsCleared,
  });

  if (!hasServiceRoleKey()) {
    return Response.json(
      { ok: false, error: "[save] SUPABASE_SERVICE_ROLE_KEY missing — cannot write anonymous_stories under RLS." },
      { status: 503 },
    );
  }
  const admin = createServiceRoleClient();
  if (!admin) {
    return Response.json({ ok: false, error: "[save] Studio desk is temporarily unavailable." }, { status: 503 });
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
    return Response.json({ ok: false, error: `[save] ${friendlyDbError(error)}` }, { status: 500 });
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
