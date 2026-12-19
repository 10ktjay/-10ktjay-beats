import { buildAttestation } from "@/lib/attestation";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { geocodeLocation } from "@/lib/geocode";
import { collectMediaFromForm, friendlyDbError, parseCoords } from "@/lib/media-upload";
import { validateExternalLink } from "@/lib/link-preview";
import { qaQueuePosition, queueReceiptMessage } from "@/lib/hub-queue";
import { connection } from "next/server";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";
import { withOptionalHiddenColumn } from "@/lib/hub-query";

const TOPICS = ["Mixing", "Beats", "Industry", "General"] as const;

const QA_PUBLIC_COLS =
  "id,author_name,topic,question,answer,status,created_at,answered_at,location_text,lat,lng,media_attachments,show_name,completed_at";

export async function GET() {
  await connection();
  const client = createServiceRoleClient() ?? createAdminClient() ?? (await createClientOrNull());
  if (!client) {
    return Response.json({ ok: false, error: "Database client unavailable.", questions: [] }, { status: 503 });
  }

  const result = await withOptionalHiddenColumn({
    withHidden: () =>
      client
        .from("qa_questions")
        .select(`${QA_PUBLIC_COLS},is_hidden`)
        .eq("status", "answered")
        .or("is_hidden.is.null,is_hidden.eq.false")
        .order("answered_at", { ascending: false })
        .limit(50),
    withoutHidden: () =>
      client
        .from("qa_questions")
        .select(QA_PUBLIC_COLS)
        .eq("status", "answered")
        .order("answered_at", { ascending: false })
        .limit(50),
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
      warnings: result.hideColumnMissing
        ? ["qa_questions.is_hidden missing — run submissions_hide_flag.sql"]
        : undefined,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const banned = await requireUserNotBanned();
  if (!banned.ok) return Response.json({ ok: false, error: banned.error }, { status: banned.status });

  const contentType = request.headers.get("content-type") || "";
  let topic = "General";
  let question = "";
  let showName = false;
  let authorName: string | null = null;
  let locationText = "";
  let rightsCleared = false;
  let lat: number | null = null;
  let lng: number | null = null;
  let media: Awaited<ReturnType<typeof collectMediaFromForm>>["media"] = [];

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    topic = String(form.get("topic") ?? "General").trim();
    question = String(form.get("question") ?? "").trim();
    showName = String(form.get("showName") ?? "") === "true";
    authorName = showName ? String(form.get("authorName") ?? "").trim() || null : null;
    locationText = String(form.get("locationText") ?? form.get("location") ?? "").trim();
    rightsCleared = String(form.get("rightsCleared") ?? "") === "true";
    const coords = parseCoords(form);
    lat = coords.lat;
    lng = coords.lng;
    const collected = await collectMediaFromForm(form, "misc");
    if (collected.error) return Response.json({ ok: false, error: collected.error }, { status: 400 });
    media = collected.media;
  } else {
    const body = (await request.json().catch(() => null)) as {
      authorName?: string;
      topic?: string;
      question?: string;
      showName?: boolean;
      locationText?: string;
      externalLink?: string;
      rightsCleared?: boolean;
      lat?: number;
      lng?: number;
    } | null;
    topic = body?.topic?.trim() || "General";
    question = body?.question?.trim() ?? "";
    showName = Boolean(body?.showName);
    authorName = showName ? body?.authorName?.trim() || null : null;
    locationText = body?.locationText?.trim() ?? "";
    rightsCleared = Boolean(body?.rightsCleared);
    lat = body?.lat ?? null;
    lng = body?.lng ?? null;
    if (body?.externalLink?.trim()) {
      const preview = validateExternalLink(body.externalLink);
      if (!preview.ok) return Response.json({ ok: false, error: preview.error }, { status: 400 });
      media = [{ type: "link", url: preview.url, name: preview.platform }];
    }
  }

  if (!TOPICS.includes(topic as (typeof TOPICS)[number])) topic = "General";
  if (!question) {
    return Response.json({ ok: false, error: "Add your question." }, { status: 400 });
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
  const attestation =
    media.length > 0
      ? buildAttestation({
          emailOrUserId: String(subject),
          filenameOrUrl: media[0]?.url || question.slice(0, 40),
          consentGranted: rightsCleared,
        })
      : null;

  const admin = createAdminClient();
  if (!admin) {
    return Response.json({ ok: false, error: "Studio desk is temporarily unavailable. Try again soon." }, { status: 503 });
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
    return Response.json({ ok: false, error: friendlyDbError(error) }, { status: 500 });
  }

  const queuePosition = await qaQueuePosition(admin, data.created_at);
  const receipt = queueReceiptMessage("Q&A", queuePosition, String(data.id));

  return Response.json({
    ok: true,
    id: data.id,
    queuePosition,
    receipt,
    message: `Question submitted for review. ${receipt}.`,
  });
}
