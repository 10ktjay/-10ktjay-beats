import { buildAttestation } from "@/lib/attestation";
import { enforceRateLimit } from "@/lib/rate-limit";
import { resolveLocationCoords } from "@/lib/geocode";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { friendlyDbError, parseCoordsFromBody, parseUploadedMedia } from "@/lib/media-upload";
import { queueReceiptMessage, storyQueuePosition } from "@/lib/hub-queue";
import { connection } from "next/server";
import { createAdminClient, createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import {
  applyPublicVisibilityFilterNoStatus,
  withOptionalVisibility,
} from "@/lib/visibility";
import { isUniversalCategory, normalizeUniversalCategory } from "@/lib/community-options";
import { filesFromMedia, notifyUploadCopy } from "@/lib/upload-copy-email";

const STORY_PUBLIC_COLS =
  "id,story_text,location_text,lat,lng,author_name,show_name,status,created_at,media_attachments,topic,completed_at";

export async function GET() {
  await connection();
  const client = createServiceRoleClient() ?? createAdminClient();
  if (!client) {
    return Response.json({ ok: false, error: "Database client unavailable.", stories: [] }, { status: 503 });
  }

  // Public list: visibility only (no approved gate). Name only when show_name opted in.
  const result = await withOptionalVisibility({
    withVisibility: () =>
      applyPublicVisibilityFilterNoStatus(
        client.from("anonymous_stories").select(`${STORY_PUBLIC_COLS},is_hidden,hidden_at,deleted_at`),
      )
        .order("created_at", { ascending: false })
        .limit(80),
    withoutVisibility: () =>
      client
        .from("anonymous_stories")
        .select(STORY_PUBLIC_COLS)
        .order("created_at", { ascending: false })
        .limit(80),
    requireHint: "Run supabase/PASTE_REACT_MAP_VISIBILITY.sql in Supabase.",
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
      warnings: result.visibilityColumnMissing
        ? ["anonymous_stories visibility columns missing — run PASTE_REACT_MAP_VISIBILITY.sql"]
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
export const maxDuration = 60;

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
    strictAnonymous?: boolean;
  } | null;

  if (!body) {
    return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const storyText = String(body.storyText ?? "").trim();
  const locationText = String(body.locationText ?? body.location ?? "").trim();
  const strictAnonymous = Boolean(body.strictAnonymous);
  const showName = strictAnonymous ? false : Boolean(body.showName);
  const authorName = showName ? String(body.authorName ?? "").trim() || null : null;
  const rightsCleared = Boolean(body.rightsCleared);
  const topicRaw = String(body.topic ?? "").trim();
  const topic = topicRaw ? normalizeUniversalCategory(topicRaw) : "Other";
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
  if (topicRaw && !isUniversalCategory(topicRaw)) {
    return Response.json({ ok: false, error: "Pick a category from the list." }, { status: 400 });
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

  await notifyUploadCopy({
    kind: "Story",
    subject: `Story · ${topic}`,
    files: filesFromMedia(media),
    lines: [
      `Name: ${authorName || "Anonymous"}`,
      `Show name: ${showName ? "yes" : "no"}`,
      `Topic: ${topic}`,
      `Location: ${locationText || "—"}`,
      `Story: ${storyText}`,
      `Link: ${String(body.externalLink ?? "").trim() || "—"}`,
      `Queue: #${queuePosition}`,
      `Receipt: ${data.id}`,
    ],
  });

  return Response.json({
    ok: true,
    id: data.id,
    queuePosition,
    receipt,
    message: strictAnonymous
      ? "Your anonymous story is in!"
      : `Story submitted. ${receipt}. It appears on the map unless hidden — name only if you opted in.`,
  });
}
