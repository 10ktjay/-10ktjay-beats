import { requireAdminSession } from "@/lib/auth/require-admin";
import { hasPermission } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  mergeReactionMedia,
  parseMediaAttachments,
  resolveMediaAttachments,
  type HubKind,
  type HubPin,
} from "@/lib/hub";

export async function GET(request: Request) {
  const auth = await requireAdminSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const access = { email: auth.profile.email, permissions: auth.profile.permissions };
  const canReact =
    hasPermission(access, "live_react_studio") || hasPermission(access, "manage_reactions");
  const canQa = hasPermission(access, "manage_qa");
  const canStories = hasPermission(access, "manage_stories");
  if (!canReact && !canQa && !canStories) {
    return Response.json({ ok: false, error: "Missing submissions permission." }, { status: 403 });
  }

  const filter = new URL(request.url).searchParams.get("filter") ?? "all";
  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const items: HubPin[] = [];

  if (canReact && (filter === "all" || filter === "reactions" || filter === "pending" || filter === "completed")) {
    let query = admin
      .from("reactions")
      .select(
        "id,artist_name,track_title,bio,location,location_text,lat,lng,social_handle,status,created_at,completed_at,media_attachments,track_url,genre,feedback_focus",
      )
      .order("created_at", { ascending: false })
      .limit(100);
    if (filter === "pending") query = query.is("completed_at", null).not("status", "ilike", "%complete%");
    if (filter === "completed") query = query.or("status.ilike.%complete%,completed_at.not.is.null");
    const { data } = await query;
    for (const row of data ?? []) {
      const media = await resolveMediaAttachments(mergeReactionMedia(row.media_attachments, row.track_url));
      items.push({
        id: row.id,
        kind: "reaction",
        title: row.track_title ?? "Untitled",
        body: row.bio ?? "",
        authorName: row.artist_name,
        locationText: row.location_text || row.location || "",
        lat: row.lat,
        lng: row.lng,
        handle: row.social_handle,
        topic: row.genre,
        media,
        status: row.completed_at ? "completed" : row.status ?? "Queued",
        createdAt: row.created_at ?? "",
        completedAt: row.completed_at ?? null,
      });
    }
  }

  if (canQa && (filter === "all" || filter === "qa" || filter === "pending" || filter === "completed")) {
    let query = admin
      .from("qa_questions")
      .select(
        "id,author_name,topic,question,answer,status,created_at,completed_at,location_text,lat,lng,media_attachments,show_name",
      )
      .order("created_at", { ascending: false })
      .limit(100);
    if (filter === "pending") query = query.eq("status", "pending");
    if (filter === "completed") query = query.or("status.eq.answered,completed_at.not.is.null");
    const { data } = await query;
    for (const row of data ?? []) {
      items.push({
        id: row.id,
        kind: "qa",
        title: row.topic ?? "Q&A",
        body: `${row.question}${row.answer ? `\n\nA: ${row.answer}` : ""}`,
        authorName: row.show_name ? row.author_name : null,
        locationText: row.location_text ?? "",
        lat: row.lat,
        lng: row.lng,
        topic: row.topic,
        media: await resolveMediaAttachments(parseMediaAttachments(row.media_attachments)),
        status: row.status ?? "pending",
        createdAt: row.created_at ?? "",
        completedAt: row.completed_at ?? null,
      });
    }
  }

  if (canStories && (filter === "all" || filter === "stories" || filter === "pending" || filter === "completed")) {
    let query = admin
      .from("anonymous_stories")
      .select(
        "id,story_text,location_text,lat,lng,author_name,show_name,status,created_at,completed_at,media_attachments,topic",
      )
      .order("created_at", { ascending: false })
      .limit(100);
    if (filter === "pending") query = query.eq("status", "pending");
    if (filter === "completed") query = query.or("status.eq.approved,completed_at.not.is.null");
    const { data } = await query;
    for (const row of data ?? []) {
      items.push({
        id: row.id,
        kind: "story",
        title: row.topic || "Story",
        body: row.story_text ?? "",
        authorName: row.show_name ? row.author_name : null,
        locationText: row.location_text ?? "",
        lat: row.lat,
        lng: row.lng,
        topic: row.topic,
        media: await resolveMediaAttachments(parseMediaAttachments(row.media_attachments)),
        status: row.status ?? "pending",
        createdAt: row.created_at ?? "",
        completedAt: row.completed_at ?? null,
      });
    }
  }

  if (filter === "reactions") {
    return Response.json({ ok: true, items: items.filter((i) => i.kind === "reaction") });
  }
  if (filter === "qa") {
    return Response.json({ ok: true, items: items.filter((i) => i.kind === "qa") });
  }
  if (filter === "stories") {
    return Response.json({ ok: true, items: items.filter((i) => i.kind === "story") });
  }

  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return Response.json({ ok: true, items });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminSession();
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    kind?: HubKind;
    action?: "complete" | "approve" | "hide" | "reject" | "answer";
    answer?: string;
  } | null;

  const id = body?.id?.trim();
  const kind = body?.kind;
  const action = body?.action;
  if (!id || !kind || !action) {
    return Response.json({ ok: false, error: "id, kind, and action required." }, { status: 400 });
  }

  const admin = createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const now = new Date().toISOString();

  if (kind === "reaction") {
    if (action === "complete") {
      const { error } = await admin
        .from("reactions")
        .update({ status: "completed", completed_at: now })
        .eq("id", id);
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    }
  }

  if (kind === "qa") {
    if (action === "answer") {
      const { error } = await admin
        .from("qa_questions")
        .update({
          answer: body.answer?.trim() || "",
          status: "answered",
          answered_at: now,
          completed_at: now,
        })
        .eq("id", id);
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    }
    if (action === "hide") {
      const { error } = await admin.from("qa_questions").update({ status: "hidden" }).eq("id", id);
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    }
    if (action === "complete") {
      const { error } = await admin
        .from("qa_questions")
        .update({ completed_at: now, status: "answered" })
        .eq("id", id);
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    }
  }

  if (kind === "story") {
    if (action === "approve") {
      const { error } = await admin
        .from("anonymous_stories")
        .update({ status: "approved", completed_at: now })
        .eq("id", id);
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    }
    if (action === "reject" || action === "hide") {
      const { error } = await admin.from("anonymous_stories").update({ status: "rejected" }).eq("id", id);
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    }
    if (action === "complete") {
      const { error } = await admin
        .from("anonymous_stories")
        .update({ completed_at: now, status: "approved" })
        .eq("id", id);
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    }
  }

  return Response.json({ ok: true });
}
