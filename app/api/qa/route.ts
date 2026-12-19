import { buildAttestation } from "@/lib/attestation";
import { requireUserNotBanned } from "@/lib/auth/require-admin";
import { geocodeLocation } from "@/lib/geocode";
import { collectMediaFromForm } from "@/lib/media-upload";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";

const TOPICS = ["Mixing", "Beats", "Industry", "General"] as const;

export async function GET() {
  const client = (await createClientOrNull()) ?? createAdminClient();
  if (!client) return Response.json({ ok: true, questions: [] });

  const { data, error } = await client
    .from("qa_questions")
    .select(
      "id,author_name,topic,question,answer,status,created_at,answered_at,location_text,lat,lng,media_attachments,show_name",
    )
    .eq("status", "answered")
    .order("answered_at", { ascending: false })
    .limit(50);

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, questions: data ?? [] });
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
  let media: Awaited<ReturnType<typeof collectMediaFromForm>>["media"] = [];

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    topic = String(form.get("topic") ?? "General").trim();
    question = String(form.get("question") ?? "").trim();
    showName = String(form.get("showName") ?? "") === "true";
    authorName = showName ? String(form.get("authorName") ?? "").trim() || null : null;
    locationText = String(form.get("locationText") ?? "").trim();
    rightsCleared = String(form.get("rightsCleared") ?? "") === "true";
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
    } | null;
    topic = body?.topic?.trim() || "General";
    question = body?.question?.trim() ?? "";
    showName = Boolean(body?.showName);
    authorName = showName ? body?.authorName?.trim() || null : null;
    locationText = body?.locationText?.trim() ?? "";
    rightsCleared = Boolean(body?.rightsCleared);
    if (body?.externalLink?.trim()) {
      media = [{ type: "link", url: body.externalLink.trim(), name: "External link" }];
    }
  }

  if (!TOPICS.includes(topic as (typeof TOPICS)[number])) topic = "General";
  if (question.length < 8) {
    return Response.json({ ok: false, error: "Question needs at least 8 characters." }, { status: 400 });
  }
  if (showName && (!authorName || authorName.length < 2)) {
    return Response.json({ ok: false, error: "Add a name/alias or uncheck include name." }, { status: 400 });
  }
  if (media.length > 0 && !rightsCleared) {
    return Response.json({ ok: false, error: "Confirm rights for uploaded media or links." }, { status: 400 });
  }

  const coords = locationText ? await geocodeLocation(locationText) : null;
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
  const client = admin ?? (await createClientOrNull());
  if (!client) return Response.json({ ok: false, error: "Database unavailable." }, { status: 503 });

  const { data, error } = await client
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
    .select("id")
    .single();

  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, id: data.id, message: "Question submitted for review." });
}
