import { buildAttestation } from "@/lib/attestation";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { resolveLocationCoords } from "@/lib/geocode";
import { friendlyDbError, parseCoordsFromBody, parseUploadedMedia } from "@/lib/media-upload";
import { qaQueuePosition, queueReceiptMessage } from "@/lib/hub-queue";
import { connection } from "next/server";
import { createAdminClient, createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";
import {
  applyPublicVisibilityFilterNoStatus,
  withOptionalVisibility,
} from "@/lib/visibility";
import { isUniversalCategory, normalizeUniversalCategory } from "@/lib/community-options";
import { filesFromMedia, notifyUploadCopy } from "@/lib/upload-copy-email";

const QA_PUBLIC_COLS =
  "id,author_name,topic,question,answer,status,created_at,answered_at,location_text,lat,lng,media_attachments,show_name,completed_at";

export async function GET() {
  await connection();
  const client = createServiceRoleClient() ?? createAdminClient() ?? (await createClientOrNull());
  if (!client) {
    return Response.json({ ok: false, error: "Database client unavailable.", questions: [] }, { status: 503 });
  }

  // Public list: visibility only (no answered gate). Name still respects show_name on the client.
  const result = await withOptionalVisibility({
    withVisibility: () =>
      applyPublicVisibilityFilterNoStatus(
        client.from("qa_questions").select(`${QA_PUBLIC_COLS},is_hidden,hidden_at,deleted_at`),
      )
        .order("created_at", { ascending: false })
        .limit(50),
    withoutVisibility: () =>
      client
        .from("qa_questions")
        .select(QA_PUBLIC_COLS)
        .order("created_at", { ascending: false })
        .limit(50),
    requireHint: "Run supabase/PASTE_REACT_MAP_VISIBILITY.sql in Supabase.",
  });

  if (result.error) {
    console.error("[qa:get]", result.error);
    return Response.json(
      { ok: false, error: result.error, questions: [] },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(
    {
      ok: true,
      questions: result.data,
      warnings: result.visibilityColumnMissing
        ? ["qa_questions visibility columns missing — run PASTE_REACT_MAP_VISIBILITY.sql"]
        : undefined,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * JSON after optional direct R2 uploads:
 * { topic, question, showName, authorName, locationText, rightsCleared,
 *   externalLink?, lat?, lng?, media?: [...] }
 */
export const maxDuration = 60;

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "qa", 8, 10 * 60 * 1000);
  if (limited) return limited;

  const banned = await requireUserNotBanned();
  if (!banned.ok) return Response.json({ ok: false, error: banned.error }, { status: banned.status });

  const body = (await request.json().catch(() => null)) as {
    authorName?: string;
    topic?: string;
    question?: string;
    showName?: boolean;
    locationText?: string;
    location?: string;
    externalLink?: string;
    rightsCleared?: boolean;
    lat?: number | null;
    lng?: number | null;
    media?: unknown;
  } | null;

  if (!body) {
    return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const topicRaw = String(body.topic ?? "").trim();
  const topic = topicRaw && isUniversalCategory(topicRaw) ? topicRaw : normalizeUniversalCategory(topicRaw);
  const question = String(body.question ?? "").trim();
  const rawName = String(body.authorName ?? "").trim();
  const showName = body.showName === false ? false : Boolean(body.showName) || Boolean(rawName && rawName !== "Anonymous");
  const authorName = showName ? rawName || "Anonymous" : null;
  const locationText = String(body.locationText ?? body.location ?? "").trim();
  const rightsCleared = Boolean(body.rightsCleared);
  const coordsBody = parseCoordsFromBody(body);
  let lat = coordsBody.lat;
  let lng = coordsBody.lng;

  const collected = parseUploadedMedia(body.media, body.externalLink);
  if (collected.error) {
    return Response.json({ ok: false, error: collected.error }, { status: 400 });
  }
  const media = collected.media;

  if (topicRaw && !isUniversalCategory(topicRaw)) {
    return Response.json({ ok: false, error: "Pick a category from the list." }, { status: 400 });
  }
  if (!question) {
    return Response.json({ ok: false, error: "Add your question." }, { status: 400 });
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
  const attestation =
    media.length > 0
      ? buildAttestation({
          emailOrUserId: String(subject),
          filenameOrUrl: media[0]?.url || question.slice(0, 40),
          consentGranted: rightsCleared,
        })
      : null;

  if (!hasServiceRoleKey()) {
    return Response.json(
      { ok: false, error: "[save] SUPABASE_SERVICE_ROLE_KEY missing — cannot write qa_questions under RLS." },
      { status: 503 },
    );
  }
  const admin = createServiceRoleClient();
  if (!admin) {
    return Response.json({ ok: false, error: "[save] Studio desk is temporarily unavailable." }, { status: 503 });
  }

  const { data, error } = await admin
    .from("qa_questions")
    .insert({
      user_id: "userId" in banned ? banned.userId : null,
      author_name: showName ? authorName : null,
      show_name: showName,
      topic,
      question,
      status: "pending",
      location_text: locationText || null,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      media_attachments: media,
      attestation_hash: attestation?.attestation_hash ?? null,
    })
    .select("id,created_at")
    .single();

  if (error) {
    return Response.json({ ok: false, error: `[save] ${friendlyDbError(error)}` }, { status: 500 });
  }

  const queuePosition = await qaQueuePosition(admin, data.created_at);
  const receipt = queueReceiptMessage("Q&A", queuePosition, String(data.id));

  await notifyUploadCopy({
    kind: "Q&A",
    subject: `Q&A · ${topic}`,
    files: filesFromMedia(media),
    lines: [
      `Name: ${authorName || "Anonymous"}`,
      `Show name: ${showName ? "yes" : "no"}`,
      `Topic: ${topic}`,
      `Location: ${locationText || "—"}`,
      `Question: ${question}`,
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
    message: `Question submitted for review. ${receipt}.`,
  });
}
