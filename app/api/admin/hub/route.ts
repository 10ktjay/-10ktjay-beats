import { requireAdminSession, requireMasterOwnerSession } from "@/lib/auth/require-admin";
import { canModerateHubSubmissions } from "@/lib/auth/permissions";
import { resolveLocationCoords } from "@/lib/geocode";
import { createAdminClient, createServiceRoleClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import {
  mergeReactionMedia,
  parseMediaAttachments,
  resolveMediaAttachments,
  type HubKind,
  type HubPin,
} from "@/lib/hub";
import { rowIsHidden } from "@/lib/hub-query";
import { withOptionalVisibility } from "@/lib/visibility";

const VIS_COLS = "is_hidden,hidden_at,deleted_at";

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

  const access = { email: profile!.email, role: profile!.role, permissions: profile!.permissions };
  const canModerate = canModerateHubSubmissions(access);
  const canReact = canModerate;
  const canQa = canModerate;
  const canStories = canModerate;
  if (!canModerate) {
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
    const result = await withOptionalVisibility({
      requireVisibility: hiddenOnly,
      requireHint:
        "Hidden filter needs visibility columns. Run supabase/PASTE_REACT_MAP_VISIBILITY.sql in Supabase.",
      withVisibility: () => {
        let query = admin
          .from("reactions")
          .select(`${REACTION_COLS},${VIS_COLS}`)
          .is("deleted_at", null);
        // Pending / Completed / Hidden are independent axes (admin queue ≠ map hiding).
        if (filter === "pending") query = query.neq("status", "completed");
        if (filter === "completed") query = query.eq("status", "completed");
        if (hiddenOnly) query = query.or("is_hidden.eq.true,hidden_at.not.is.null");
        return query.order("created_at", { ascending: false }).limit(100);
      },
      withoutVisibility: () => {
        let query = admin.from("reactions").select(REACTION_COLS);
        if (filter === "pending") query = query.neq("status", "completed");
        if (filter === "completed") query = query.eq("status", "completed");
        return query.order("created_at", { ascending: false }).limit(100);
      },
    });
    if (result.error) errors.push(`reactions: ${result.error}`);
    if (result.visibilityColumnMissing && !hiddenOnly) {
      warnings.push(
        "reactions visibility columns missing — run PASTE_REACT_MAP_VISIBILITY.sql for Hide/Delete.",
      );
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
        isHidden: rowIsHidden(row as { is_hidden?: boolean | null; hidden_at?: string | null }),
      });
    }
  }

  if (canQa && includeFilter && filter !== "reactions" && filter !== "stories") {
    const result = await withOptionalVisibility({
      requireVisibility: hiddenOnly,
      requireHint:
        "Hidden filter needs visibility columns. Run supabase/PASTE_REACT_MAP_VISIBILITY.sql in Supabase.",
      withVisibility: () => {
        let query = admin
          .from("qa_questions")
          .select(`${QA_COLS},${VIS_COLS}`)
          .is("deleted_at", null);
        if (filter === "pending") query = query.neq("status", "completed");
        if (filter === "completed") query = query.eq("status", "completed");
        if (hiddenOnly) query = query.or("is_hidden.eq.true,hidden_at.not.is.null");
        return query.order("created_at", { ascending: false }).limit(100);
      },
      withoutVisibility: () => {
        let query = admin.from("qa_questions").select(QA_COLS);
        if (filter === "pending") query = query.neq("status", "completed");
        if (filter === "completed") query = query.eq("status", "completed");
        return query.order("created_at", { ascending: false }).limit(100);
      },
    });
    if (result.error) errors.push(`qa_questions: ${result.error}`);
    if (result.visibilityColumnMissing && !hiddenOnly) {
      warnings.push(
        "qa_questions visibility columns missing — run PASTE_REACT_MAP_VISIBILITY.sql for Hide/Delete.",
      );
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
        isHidden: rowIsHidden(row as { is_hidden?: boolean | null; hidden_at?: string | null }),
      });
    }
  }

  if (canStories && includeFilter && filter !== "reactions" && filter !== "qa") {
    const result = await withOptionalVisibility({
      requireVisibility: hiddenOnly,
      requireHint:
        "Hidden filter needs visibility columns. Run supabase/PASTE_REACT_MAP_VISIBILITY.sql in Supabase.",
      withVisibility: () => {
        let query = admin
          .from("anonymous_stories")
          .select(`${STORY_COLS},${VIS_COLS}`)
          .is("deleted_at", null);
        if (filter === "pending") query = query.neq("status", "completed");
        if (filter === "completed") query = query.eq("status", "completed");
        if (hiddenOnly) query = query.or("is_hidden.eq.true,hidden_at.not.is.null");
        return query.order("created_at", { ascending: false }).limit(100);
      },
      withoutVisibility: () => {
        let query = admin.from("anonymous_stories").select(STORY_COLS);
        if (filter === "pending") query = query.neq("status", "completed");
        if (filter === "completed") query = query.eq("status", "completed");
        return query.order("created_at", { ascending: false }).limit(100);
      },
    });
    if (result.error) errors.push(`anonymous_stories: ${result.error}`);
    if (result.visibilityColumnMissing && !hiddenOnly) {
      warnings.push(
        "anonymous_stories visibility columns missing — run PASTE_REACT_MAP_VISIBILITY.sql for Hide/Delete.",
      );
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
        isHidden: rowIsHidden(row as { is_hidden?: boolean | null; hidden_at?: string | null }),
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
  const auth = await requireAdminSession("moderation_users");
  if (!auth.ok) return Response.json({ ok: false, error: auth.error }, { status: auth.status });

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    kind?: HubKind;
    action?: "complete" | "approve" | "hide" | "reject" | "answer" | "regeocode";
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

  if (action === "regeocode") {
    const table =
      kind === "reaction" ? "reactions" : kind === "qa" ? "qa_questions" : "anonymous_stories";
    const existing = await readLocationRow(admin, table, id);
    if (!existing) return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
    const coords = await resolveLocationCoords({
      locationText: existing.locationText,
      lat: null,
      lng: null,
    });
    if (!coords) {
      return Response.json(
        {
          ok: false,
          error: existing.locationText
            ? `Could not geocode "${existing.locationText}".`
            : "No location text to geocode.",
        },
        { status: 422 },
      );
    }
    const { data, error } = await admin
      .from(table)
      .update({ lat: coords.lat, lng: coords.lng })
      .eq("id", id)
      .select("id,lat,lng,status,completed_at,is_hidden")
      .maybeSingle();
    if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    if (!data) return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
    return Response.json({
      ok: true,
      lat: data.lat ?? coords.lat,
      lng: data.lng ?? coords.lng,
      status: data.status ?? null,
      completedAt: data.completed_at ?? null,
      isHidden: Boolean(data.is_hidden),
    });
  }

  if (kind === "reaction") {
    if (action === "complete") {
      // Mark Completed must not hide pins — geocode like Approve & Show so queued Atlanta rows stay mappable.
      const coords = await resolveCoordsForId(admin, "reactions", id);
      const { data, error } = await admin
        .from("reactions")
        .update({
          status: "completed",
          completed_at: now,
          ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
        })
        .eq("id", id)
        .select("id,status,completed_at,lat,lng,is_hidden")
        .maybeSingle();
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
      if (!data) return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
      return Response.json({
        ok: true,
        status: data.status,
        completedAt: data.completed_at,
        lat: data.lat,
        lng: data.lng,
        isHidden: Boolean(data.is_hidden),
      });
    }
    if (action === "approve") {
      // Reactions are public when consenting + not hidden/deleted (any queue status).
      const coords = await resolveCoordsForId(admin, "reactions", id);
      const { data, error } = await admin
        .from("reactions")
        .update({
          is_hidden: false,
          hidden_at: null,
          ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
        })
        .eq("id", id)
        .select("id,status,completed_at,lat,lng,is_hidden,hidden_at")
        .maybeSingle();
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
      if (!data) return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
      return Response.json({
        ok: true,
        status: data.status,
        completedAt: data.completed_at,
        lat: data.lat,
        lng: data.lng,
        isHidden: Boolean(data.is_hidden),
      });
    }
  }

  if (kind === "qa") {
    if (action === "answer") {
      const coords = await resolveCoordsForId(admin, "qa_questions", id);
      const { error } = await admin
        .from("qa_questions")
        .update({
          answer: body.answer?.trim() || "",
          status: "answered",
          answered_at: now,
          completed_at: now,
          is_hidden: false,
          hidden_at: null,
          ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
        })
        .eq("id", id);
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    }
    if (action === "hide") {
      // Prefer is_hidden via /api/admin/submissions/visibility; legacy status=hidden kept for old clients.
      const { error } = await admin
        .from("qa_questions")
        .update({ status: "hidden", is_hidden: true, hidden_at: new Date().toISOString() })
        .eq("id", id);
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    }
    if (action === "complete") {
      const coords = await resolveCoordsForId(admin, "qa_questions", id);
      const { data, error } = await admin
        .from("qa_questions")
        .update({
          status: "completed",
          completed_at: now,
          ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
        })
        .eq("id", id)
        .select("id,status,completed_at,lat,lng,is_hidden")
        .maybeSingle();
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
      if (!data) return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
      return Response.json({
        ok: true,
        status: data.status,
        completedAt: data.completed_at,
        lat: data.lat,
        lng: data.lng,
        isHidden: Boolean(data.is_hidden),
      });
    }
  }

  if (kind === "story") {
    if (action === "approve") {
      // Status approved is admin-queue metadata; map visibility is hide/delete only.
      const coords = await resolveCoordsForId(admin, "anonymous_stories", id);
      const { data, error } = await admin
        .from("anonymous_stories")
        .update({
          status: "approved",
          is_hidden: false,
          hidden_at: null,
          ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
        })
        .eq("id", id)
        .select("id,status,completed_at,lat,lng,is_hidden,hidden_at")
        .maybeSingle();
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
      if (!data) return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
      return Response.json({
        ok: true,
        status: data.status,
        completedAt: data.completed_at,
        lat: data.lat,
        lng: data.lng,
        isHidden: Boolean(data.is_hidden),
      });
    }
    if (action === "reject" || action === "hide") {
      const { error } = await admin.from("anonymous_stories").update({ status: "rejected" }).eq("id", id);
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    }
    if (action === "complete") {
      const coords = await resolveCoordsForId(admin, "anonymous_stories", id);
      const { data, error } = await admin
        .from("anonymous_stories")
        .update({
          status: "completed",
          completed_at: now,
          ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
        })
        .eq("id", id)
        .select("id,status,completed_at,lat,lng,is_hidden")
        .maybeSingle();
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
      if (!data) return Response.json({ ok: false, error: "Submission not found." }, { status: 404 });
      return Response.json({
        ok: true,
        status: data.status,
        completedAt: data.completed_at,
        lat: data.lat,
        lng: data.lng,
        isHidden: Boolean(data.is_hidden),
      });
    }
  }

  return Response.json({ ok: true, status: action === "complete" ? "completed" : undefined });
}

async function readLocationRow(
  admin: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  table: "reactions" | "qa_questions" | "anonymous_stories",
  id: string,
): Promise<{ locationText: string; lat: number | null; lng: number | null } | null> {
  if (table === "reactions") {
    const { data } = await admin
      .from("reactions")
      .select("location,location_text,lat,lng")
      .eq("id", id)
      .maybeSingle();
    if (!data) return null;
    return {
      locationText: String((data.location_text || data.location || "") as string).trim(),
      lat: data.lat ?? null,
      lng: data.lng ?? null,
    };
  }
  const { data } = await admin.from(table).select("location_text,lat,lng").eq("id", id).maybeSingle();
  if (!data) return null;
  return {
    locationText: String((data.location_text || "") as string).trim(),
    lat: data.lat ?? null,
    lng: data.lng ?? null,
  };
}

async function resolveCoordsForId(
  admin: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  table: "reactions" | "qa_questions" | "anonymous_stories",
  id: string,
): Promise<{ lat: number; lng: number } | null> {
  const row = await readLocationRow(admin, table, id);
  if (!row) return null;
  return resolveLocationCoords({
    locationText: row.locationText,
    lat: row.lat,
    lng: row.lng,
  });
}
