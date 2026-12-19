import { requireAdminSession, requireMasterOwnerSession } from "@/lib/auth/require-admin";
import { hasPermission, isOwnerAccount } from "@/lib/auth/permissions";
import { createAdminClient, createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import {
  mergeReactionMedia,
  parseMediaAttachments,
  resolveMediaAttachments,
  type HubKind,
  type HubPin,
} from "@/lib/hub";
import { rowIsHidden, withOptionalHiddenColumn } from "@/lib/hub-query";

function displayStatus(status: string | null | undefined, completedAt: string | null | undefined) {
  const normalized = (status ?? "").trim().toLowerCase();
  if (normalized === "completed" || completedAt) return "completed";
  return status?.trim() || "Queued";
}

const REACTION_COLS =
  "id,artist_name,track_title,bio,location,location_text,lat,lng,social_handle,status,created_at,completed_at,media_attachments,track_url,genre,feedback_focus";
const QA_COLS =
  "id,author_name,topic,question,answer,status,created_at,completed_at,location_text,lat,lng,media_attachments,show_name";
const STORY_COLS =
  "id,story_text,location_text,lat,lng,author_name,show_name,status,created_at,completed_at,media_attachments,topic";

export async function GET(request: Request) {
  const ownerAuth = await requireMasterOwnerSession();
  let profile = ownerAuth.ok ? ownerAuth.profile : null;
  if (!ownerAuth.ok) {
    const auth = await requireAdminSession();
    if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });
    profile = auth.profile;
  }

  const access = { email: profile!.email, permissions: profile!.permissions };
  const owner = isOwnerAccount({ email: profile!.email, role: profile!.role });
  const canReact =
    owner || hasPermission(access, "live_react_studio") || hasPermission(access, "manage_reactions");
  const canQa = owner || hasPermission(access, "manage_qa");
  const canStories = owner || hasPermission(access, "manage_stories");
  if (!canReact && !canQa && !canStories) {
    return Response.json({ ok: false, error: "Missing submissions permission." }, { status: 403 });
  }

  if (!hasServiceRoleKey()) {
    return Response.json(
      {
        ok: false,
        error: "SUPABASE_SERVICE_ROLE_KEY is missing — Live Desk cannot load submissions.",
        items: [],
      },
      { status: 503 },
    );
  }

  const admin = createServiceRoleClient() ?? createAdminClient();
  if (!admin) {
    return Response.json({ ok: false, error: "Admin client unavailable.", items: [] }, { status: 503 });
  }

  const filter = new URL(request.url).searchParams.get("filter") ?? "all";
  const items: HubPin[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  const hiddenOnly = filter === "hidden";

  const statusFilters = ["all", "reactions", "qa", "stories", "pending", "completed", "hidden"] as const;
  const includeFilter = (statusFilters as readonly string[]).includes(filter);

  if (canReact && includeFilter && filter !== "qa" && filter !== "stories") {
    const result = await withOptionalHiddenColumn({
      requireHiddenColumn: hiddenOnly,
      withHidden: () => {
        let query = admin.from("reactions").select(`${REACTION_COLS},is_hidden`);
        // Pending / Completed / Hidden are independent axes (completed+hidden appears in both Completed and Hidden).
        if (filter === "pending") query = query.neq("status", "completed");
        if (filter === "completed") query = query.eq("status", "completed");
        if (hiddenOnly) query = query.eq("is_hidden", true);
        return query.order("created_at", { ascending: false }).limit(100);
      },
      withoutHidden: () => {
        let query = admin.from("reactions").select(REACTION_COLS);
        if (filter === "pending") query = query.neq("status", "completed");
        if (filter === "completed") query = query.eq("status", "completed");
        return query.order("created_at", { ascending: false }).limit(100);
      },
    });
    if (result.error) errors.push(`reactions: ${result.error}`);
    if (result.hideColumnMissing && !hiddenOnly) {
      warnings.push("reactions.is_hidden missing — run submissions_hide_flag.sql for Hide/Show.");
    }
    for (const row of result.data) {
      const media = await resolveMediaAttachments(
        mergeReactionMedia(row.media_attachments, row.track_url as string | null | undefined),
      );
      items.push({
        id: row.id as string,
        kind: "reaction",
        title: (row.track_title as string | null) ?? "Untitled",
        body: (row.bio as string | null) ?? "",
        authorName: (row.artist_name as string | null) ?? null,
        locationText:
          ((row.location_text as string | null) || (row.location as string | null) || "") as string,
        lat: (row.lat as number | null) ?? null,
        lng: (row.lng as number | null) ?? null,
        handle: (row.social_handle as string | null) ?? null,
        topic: (row.genre as string | null) ?? null,
        media,
        status: displayStatus(row.status as string | null, row.completed_at as string | null),
        createdAt: (row.created_at as string | null) ?? "",
        completedAt: (row.completed_at as string | null) ?? null,
        isHidden: rowIsHidden(row as { is_hidden?: boolean | null }),
      });
    }
  }

  if (canQa && includeFilter && filter !== "reactions" && filter !== "stories") {
    const result = await withOptionalHiddenColumn({
      requireHiddenColumn: hiddenOnly,
      withHidden: () => {
        let query = admin.from("qa_questions").select(`${QA_COLS},is_hidden`);
        if (filter === "pending") query = query.neq("status", "completed");
        if (filter === "completed") query = query.eq("status", "completed");
        if (hiddenOnly) query = query.eq("is_hidden", true);
        return query.order("created_at", { ascending: false }).limit(100);
      },
      withoutHidden: () => {
        let query = admin.from("qa_questions").select(QA_COLS);
        if (filter === "pending") query = query.neq("status", "completed");
        if (filter === "completed") query = query.eq("status", "completed");
        return query.order("created_at", { ascending: false }).limit(100);
      },
    });
    if (result.error) errors.push(`qa_questions: ${result.error}`);
    if (result.hideColumnMissing && !hiddenOnly) {
      warnings.push("qa_questions.is_hidden missing — run submissions_hide_flag.sql for Hide/Show.");
    }
    for (const row of result.data) {
      items.push({
        id: row.id as string,
        kind: "qa",
        title: (row.topic as string | null) ?? "Q&A",
        body: `${row.question ?? ""}${row.answer ? `\n\nA: ${row.answer}` : ""}`,
        authorName: row.show_name ? ((row.author_name as string | null) ?? null) : null,
        locationText: (row.location_text as string | null) ?? "",
        lat: (row.lat as number | null) ?? null,
        lng: (row.lng as number | null) ?? null,
        topic: (row.topic as string | null) ?? null,
        media: await resolveMediaAttachments(parseMediaAttachments(row.media_attachments)),
        status: displayStatus(row.status as string | null, row.completed_at as string | null),
        createdAt: (row.created_at as string | null) ?? "",
        completedAt: (row.completed_at as string | null) ?? null,
        isHidden: rowIsHidden(row as { is_hidden?: boolean | null }),
      });
    }
  }

  if (canStories && includeFilter && filter !== "reactions" && filter !== "qa") {
    const result = await withOptionalHiddenColumn({
      requireHiddenColumn: hiddenOnly,
      withHidden: () => {
        let query = admin.from("anonymous_stories").select(`${STORY_COLS},is_hidden`);
        if (filter === "pending") query = query.neq("status", "completed");
        if (filter === "completed") query = query.eq("status", "completed");
        if (hiddenOnly) query = query.eq("is_hidden", true);
        return query.order("created_at", { ascending: false }).limit(100);
      },
      withoutHidden: () => {
        let query = admin.from("anonymous_stories").select(STORY_COLS);
        if (filter === "pending") query = query.neq("status", "completed");
        if (filter === "completed") query = query.eq("status", "completed");
        return query.order("created_at", { ascending: false }).limit(100);
      },
    });
    if (result.error) errors.push(`anonymous_stories: ${result.error}`);
    if (result.hideColumnMissing && !hiddenOnly) {
      warnings.push("anonymous_stories.is_hidden missing — run submissions_hide_flag.sql for Hide/Show.");
    }
    for (const row of result.data) {
      items.push({
        id: row.id as string,
        kind: "story",
        title: (row.topic as string | null) || "Story",
        body: (row.story_text as string | null) ?? "",
        authorName: row.show_name ? ((row.author_name as string | null) ?? null) : null,
        locationText: (row.location_text as string | null) ?? "",
        lat: (row.lat as number | null) ?? null,
        lng: (row.lng as number | null) ?? null,
        topic: (row.topic as string | null) ?? null,
        media: await resolveMediaAttachments(parseMediaAttachments(row.media_attachments)),
        status: displayStatus(row.status as string | null, row.completed_at as string | null),
        createdAt: (row.created_at as string | null) ?? "",
        completedAt: (row.completed_at as string | null) ?? null,
        isHidden: rowIsHidden(row as { is_hidden?: boolean | null }),
      });
    }
  }

  if (errors.length && items.length === 0) {
    return Response.json(
      { ok: false, error: errors.join(" · "), warnings, items: [] },
      { status: 500 },
    );
  }

  if (filter === "reactions") {
    return Response.json({
      ok: true,
      items: items.filter((i) => i.kind === "reaction"),
      warnings: warnings.length ? warnings : undefined,
      partialErrors: errors.length ? errors : undefined,
    });
  }
  if (filter === "qa") {
    return Response.json({
      ok: true,
      items: items.filter((i) => i.kind === "qa"),
      warnings: warnings.length ? warnings : undefined,
      partialErrors: errors.length ? errors : undefined,
    });
  }
  if (filter === "stories") {
    return Response.json({
      ok: true,
      items: items.filter((i) => i.kind === "story"),
      warnings: warnings.length ? warnings : undefined,
      partialErrors: errors.length ? errors : undefined,
    });
  }

  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return Response.json({
    ok: true,
    items,
    warnings: warnings.length ? warnings : undefined,
    partialErrors: errors.length ? errors : undefined,
  });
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

  if (action === "complete" && !hasServiceRoleKey()) {
    return Response.json(
      {
        ok: false,
        error: "SUPABASE_SERVICE_ROLE_KEY is missing — Mark Completed cannot update the database.",
      },
      { status: 503 },
    );
  }

  const admin = createServiceRoleClient() ?? createAdminClient();
  if (!admin) return Response.json({ ok: false, error: "Admin client unavailable." }, { status: 503 });

  const now = new Date().toISOString();

  if (kind === "reaction") {
    if (action === "complete") {
      const { data, error } = await admin
        .from("reactions")
        .update({ status: "completed", completed_at: now })
        .eq("id", id)
        .select("id,status,completed_at")
        .maybeSingle();
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
      if (!data) return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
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
      const { data, error } = await admin
        .from("qa_questions")
        .update({ status: "completed", completed_at: now })
        .eq("id", id)
        .select("id,status,completed_at")
        .maybeSingle();
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
      if (!data) return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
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
      const { data, error } = await admin
        .from("anonymous_stories")
        .update({ status: "completed", completed_at: now })
        .eq("id", id)
        .select("id,status,completed_at")
        .maybeSingle();
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
      if (!data) return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
    }
  }

  return Response.json({ ok: true, status: action === "complete" ? "completed" : undefined });
}
