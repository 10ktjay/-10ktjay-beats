import { connection } from "next/server";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";
import {
  hubPinIsCompleted,
  mergeReactionMedia,
  parseMediaAttachments,
  resolveMediaAttachments,
  type HubPin,
} from "@/lib/hub";
import { withOptionalHiddenColumn } from "@/lib/hub-query";

const REACTION_COLS =
  "id,artist_name,track_title,bio,location,location_text,lat,lng,social_handle,status,created_at,completed_at,media_attachments,consent_public,track_url";
const QA_COLS =
  "id,author_name,topic,question,answer,status,created_at,completed_at,location_text,lat,lng,media_attachments,show_name";
const STORY_COLS =
  "id,story_text,location_text,lat,lng,author_name,show_name,status,created_at,completed_at,media_attachments,topic";

function noStore(body: unknown, init?: { status?: number }) {
  return Response.json(body, {
    status: init?.status ?? 200,
    headers: {
      "Cache-Control": "no-store, max-age=0, must-revalidate",
    },
  });
}

export async function GET(request: Request) {
  await connection(); // request-time only — no stale CDN/static feed
  const filter = new URL(request.url).searchParams.get("filter") ?? "all";
  // Prefer service role so public feed is not emptied by RLS edge cases.
  const client = createServiceRoleClient() ?? createAdminClient() ?? (await createClientOrNull());
  if (!client) {
    return noStore(
      { ok: false, error: "Database client unavailable.", pins: [] as HubPin[] },
      { status: 503 },
    );
  }

  const pins: HubPin[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];

  // Public /react map/feed status rules:
  // - reactions: consenting + not hidden (Queued/pending/completed all OK; Hidden is is_hidden only)
  // - qa: answered|completed + not hidden (Pending stays private until answered)
  // - stories: approved|completed + not hidden (Pending needs Approve & Show on Map)
  if (filter === "all" || filter === "reactions") {
    // Visibility = not hidden. Do NOT filter by status (queued AND completed both public).
    const result = await withOptionalHiddenColumn({
      withHidden: () =>
        client
          .from("reactions")
          .select(`${REACTION_COLS},is_hidden`)
          .eq("consent_public", true)
          .or("is_hidden.is.null,is_hidden.eq.false")
          .order("created_at", { ascending: false })
          .limit(80),
      withoutHidden: () =>
        client
          .from("reactions")
          .select(REACTION_COLS)
          .eq("consent_public", true)
          .order("created_at", { ascending: false })
          .limit(80),
    });
    if (result.error) errors.push(`reactions: ${result.error}`);
    if (result.hideColumnMissing) {
      warnings.push("reactions.is_hidden missing — showing all consenting reactions until hide migration runs.");
    }
    for (const row of result.data) {
      const media = await resolveMediaAttachments(mergeReactionMedia(row.media_attachments, row.track_url));
      const rawStatus = (row.status as string | null) ?? "Queued";
      const completedAt = (row.completed_at as string | null) ?? null;
      const pin: HubPin = {
        id: row.id as string,
        kind: "reaction",
        title: (row.track_title as string | null) ?? "Untitled",
        body: (row.bio as string | null) ?? "",
        authorName: (row.artist_name as string | null) ?? null,
        locationText: ((row.location_text as string | null) || (row.location as string | null) || "") as string,
        lat: (row.lat as number | null) ?? null,
        lng: (row.lng as number | null) ?? null,
        handle: (row.social_handle as string | null) ?? null,
        media,
        status: rawStatus,
        createdAt: (row.created_at as string | null) ?? "",
        completedAt,
        isHidden: false,
      };
      if (hubPinIsCompleted(pin)) {
        pin.status = "completed";
      }
      pins.push(pin);
    }
  }

  if (filter === "all" || filter === "qa") {
    // Public Q&A: answered or completed, never hidden. Pending stays private until answered.
    const result = await withOptionalHiddenColumn({
      withHidden: () =>
        client
          .from("qa_questions")
          .select(`${QA_COLS},is_hidden`)
          .in("status", ["answered", "completed"])
          .or("is_hidden.is.null,is_hidden.eq.false")
          .order("created_at", { ascending: false })
          .limit(60),
      withoutHidden: () =>
        client
          .from("qa_questions")
          .select(QA_COLS)
          .in("status", ["answered", "completed"])
          .order("created_at", { ascending: false })
          .limit(60),
    });
    if (result.error) errors.push(`qa_questions: ${result.error}`);
    if (result.hideColumnMissing) {
      warnings.push("qa_questions.is_hidden missing — showing answered Q&A until hide migration runs.");
    }
    for (const row of result.data) {
      const pin: HubPin = {
        id: row.id as string,
        kind: "qa",
        title: (row.topic as string | null) ?? "Q&A",
        body: `${row.question ?? ""}${row.answer ? `\n\n${row.answer}` : ""}`,
        authorName: row.show_name === false ? null : ((row.author_name as string | null) ?? null),
        locationText: (row.location_text as string | null) ?? "",
        lat: (row.lat as number | null) ?? null,
        lng: (row.lng as number | null) ?? null,
        topic: (row.topic as string | null) ?? null,
        media: await resolveMediaAttachments(parseMediaAttachments(row.media_attachments)),
        status: (row.status as string | null) ?? "answered",
        createdAt: (row.created_at as string | null) ?? "",
        completedAt: (row.completed_at as string | null) ?? null,
        isHidden: false,
      };
      if (hubPinIsCompleted(pin) || pin.status === "answered") {
        // answered counts as completed for the public badge
        if (pin.status === "completed" || pin.completedAt) pin.status = "completed";
      }
      pins.push(pin);
    }
  }

  if (filter === "all" || filter === "stories") {
    const result = await withOptionalHiddenColumn({
      withHidden: () =>
        client
          .from("anonymous_stories")
          .select(`${STORY_COLS},is_hidden`)
          .in("status", ["approved", "completed"])
          .or("is_hidden.is.null,is_hidden.eq.false")
          .order("created_at", { ascending: false })
          .limit(60),
      withoutHidden: () =>
        client
          .from("anonymous_stories")
          .select(STORY_COLS)
          .in("status", ["approved", "completed"])
          .order("created_at", { ascending: false })
          .limit(60),
    });
    if (result.error) errors.push(`anonymous_stories: ${result.error}`);
    if (result.hideColumnMissing) {
      warnings.push("anonymous_stories.is_hidden missing — showing approved stories until hide migration runs.");
    }
    for (const row of result.data) {
      const pin: HubPin = {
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
        status: (row.status as string | null) ?? "approved",
        createdAt: (row.created_at as string | null) ?? "",
        completedAt: (row.completed_at as string | null) ?? null,
        isHidden: false,
      };
      if (hubPinIsCompleted(pin)) pin.status = "completed";
      pins.push(pin);
    }
  }

  if (errors.length && pins.length === 0) {
    return noStore({ ok: false, error: errors.join(" · "), warnings, pins: [] }, { status: 500 });
  }

  // Drop obvious smoke-test submissions so they never appear on the public map.
  const publicPins = pins.filter((pin) => !isSmokeTestPin(pin));
  publicPins.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return noStore({
    ok: true,
    pins: publicPins,
    warnings: warnings.length ? warnings : undefined,
    partialErrors: errors.length ? errors : undefined,
  });
}

/** Staging leftovers like title/author "Test" — hide from public feed until moderated. */
function isSmokeTestPin(pin: HubPin) {
  const title = pin.title.trim().toLowerCase();
  const author = (pin.authorName ?? "").trim().toLowerCase();
  const body = (pin.body ?? "").trim().toLowerCase();
  if ((title === "test" || title === "text") && (author === "test" || author === "text")) return true;
  if (title === "test" && body === "test") return true;
  return false;
}
