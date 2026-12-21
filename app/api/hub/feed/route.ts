import { connection } from "next/server";
import { createAdminClient, createServiceRoleClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";
import {
  coerceCoord,
  hubPinIsCompleted,
  mergeReactionMedia,
  parseMediaAttachments,
  resolveMediaAttachments,
  type HubPin,
} from "@/lib/hub";
import {
  applyPublicVisibilityFilterNoStatus,
  withOptionalVisibility,
} from "@/lib/visibility";

const REACTION_COLS =
  "id,artist_name,track_title,bio,location,location_text,lat,lng,social_handle,status,created_at,completed_at,media_attachments,consent_public,track_url";
const QA_COLS =
  "id,author_name,topic,question,answer,status,created_at,completed_at,location_text,lat,lng,media_attachments,show_name";
const STORY_COLS =
  "id,story_text,location_text,lat,lng,author_name,show_name,status,created_at,completed_at,media_attachments,topic";

const VIS_COLS = "is_hidden,hidden_at,deleted_at";

function noStore(body: unknown, init?: { status?: number }) {
  return Response.json(body, {
    status: init?.status ?? 200,
    headers: {
      "Cache-Control": "no-store, max-age=0, must-revalidate",
    },
  });
}

function publicAuthorName(showName: unknown, authorName: unknown): string | null {
  if (showName === false || showName == null) return null;
  if (showName !== true) return null;
  const name = typeof authorName === "string" ? authorName.trim() : "";
  return name || null;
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

  // Public /react map/feed visibility:
  // - Filter only: not hidden (is_hidden=false / hidden_at IS NULL) + deleted_at IS NULL
  // - Status pending/completed/approved is admin-queue only — never map hiding
  // - Reactions still require consent_public (user opted into the public map)
  // - Anonymous: location/message/media always; name only when show_name opted in
  if (filter === "all" || filter === "reactions") {
    const result = await withOptionalVisibility({
      withVisibility: () =>
        applyPublicVisibilityFilterNoStatus(
          client
            .from("reactions")
            .select(`${REACTION_COLS},${VIS_COLS}`)
            .eq("consent_public", true),
        )
          .order("created_at", { ascending: false })
          .limit(80),
      withoutVisibility: () =>
        client
          .from("reactions")
          .select(REACTION_COLS)
          .eq("consent_public", true)
          .order("created_at", { ascending: false })
          .limit(80),
      requireHint: "Run supabase/PASTE_REACT_MAP_VISIBILITY.sql in Supabase.",
    });
    if (result.error) errors.push(`reactions: ${result.error}`);
    if (result.visibilityColumnMissing) {
      warnings.push(
        "reactions visibility columns missing — showing consenting reactions until PASTE_REACT_MAP_VISIBILITY.sql runs.",
      );
    }
    for (const row of result.data) {
      try {
        if (!row?.id) continue;
        const media = await resolveMediaAttachments(
          mergeReactionMedia(row.media_attachments, row.track_url as string | null | undefined),
        ).catch(() => [] as HubPin["media"]);
        const rawStatus = (row.status as string | null) ?? "Queued";
        const completedAt = (row.completed_at as string | null) ?? null;
        const pin: HubPin = {
          id: String(row.id),
          kind: "reaction",
          title: (row.track_title as string | null) ?? "Untitled",
          body: (row.bio as string | null) ?? "",
          authorName: (row.artist_name as string | null) ?? null,
          locationText: ((row.location_text as string | null) || (row.location as string | null) || "") as string,
          lat: coerceCoord(row.lat),
          lng: coerceCoord(row.lng),
          handle: (row.social_handle as string | null) ?? null,
          media: Array.isArray(media) ? media : [],
          status: rawStatus,
          createdAt: (row.created_at as string | null) ?? "",
          completedAt,
          isHidden: false,
        };
        if (hubPinIsCompleted(pin)) {
          pin.status = "completed";
        }
        pins.push(pin);
      } catch (err) {
        errors.push(
          `reactions:${String((row as { id?: string })?.id ?? "?")}: ${
            err instanceof Error ? err.message : "row skipped"
          }`,
        );
      }
    }
  }

  if (filter === "all" || filter === "qa") {
    const result = await withOptionalVisibility({
      withVisibility: () =>
        applyPublicVisibilityFilterNoStatus(
          client.from("qa_questions").select(`${QA_COLS},${VIS_COLS}`),
        )
          .order("created_at", { ascending: false })
          .limit(60),
      withoutVisibility: () =>
        client
          .from("qa_questions")
          .select(QA_COLS)
          .order("created_at", { ascending: false })
          .limit(60),
      requireHint: "Run supabase/PASTE_REACT_MAP_VISIBILITY.sql in Supabase.",
    });
    if (result.error) errors.push(`qa_questions: ${result.error}`);
    if (result.visibilityColumnMissing) {
      warnings.push(
        "qa_questions visibility columns missing — showing Q&A until PASTE_REACT_MAP_VISIBILITY.sql runs.",
      );
    }
    for (const row of result.data) {
      try {
        if (!row?.id) continue;
        const media = await resolveMediaAttachments(parseMediaAttachments(row.media_attachments)).catch(
          () => [] as HubPin["media"],
        );
        const pin: HubPin = {
          id: String(row.id),
          kind: "qa",
          title: (row.topic as string | null) ?? "Q&A",
          body: `${row.question ?? ""}${row.answer ? `\n\n${row.answer}` : ""}`,
          authorName: publicAuthorName(row.show_name, row.author_name),
          locationText: (row.location_text as string | null) ?? "",
          lat: coerceCoord(row.lat),
          lng: coerceCoord(row.lng),
          topic: (row.topic as string | null) ?? null,
          media: Array.isArray(media) ? media : [],
          status: (row.status as string | null) ?? "pending",
          createdAt: (row.created_at as string | null) ?? "",
          completedAt: (row.completed_at as string | null) ?? null,
          isHidden: false,
        };
        if (hubPinIsCompleted(pin) || pin.status === "answered") {
          if (pin.status === "completed" || pin.completedAt) pin.status = "completed";
        }
        pins.push(pin);
      } catch (err) {
        errors.push(
          `qa:${String((row as { id?: string })?.id ?? "?")}: ${
            err instanceof Error ? err.message : "row skipped"
          }`,
        );
      }
    }
  }

  if (filter === "all" || filter === "stories") {
    const result = await withOptionalVisibility({
      withVisibility: () =>
        applyPublicVisibilityFilterNoStatus(
          client.from("anonymous_stories").select(`${STORY_COLS},${VIS_COLS}`),
        )
          .order("created_at", { ascending: false })
          .limit(60),
      withoutVisibility: () =>
        client
          .from("anonymous_stories")
          .select(STORY_COLS)
          .order("created_at", { ascending: false })
          .limit(60),
      requireHint: "Run supabase/PASTE_REACT_MAP_VISIBILITY.sql in Supabase.",
    });
    if (result.error) errors.push(`anonymous_stories: ${result.error}`);
    if (result.visibilityColumnMissing) {
      warnings.push(
        "anonymous_stories visibility columns missing — showing stories until PASTE_REACT_MAP_VISIBILITY.sql runs.",
      );
    }
    for (const row of result.data) {
      try {
        if (!row?.id) continue;
        const media = await resolveMediaAttachments(parseMediaAttachments(row.media_attachments)).catch(
          () => [] as HubPin["media"],
        );
        const pin: HubPin = {
          id: String(row.id),
          kind: "story",
          title: (row.topic as string | null) || "Story",
          body: (row.story_text as string | null) ?? "",
          authorName: publicAuthorName(row.show_name, row.author_name),
          locationText: (row.location_text as string | null) ?? "",
          lat: coerceCoord(row.lat),
          lng: coerceCoord(row.lng),
          topic: (row.topic as string | null) ?? null,
          media: Array.isArray(media) ? media : [],
          status: (row.status as string | null) ?? "pending",
          createdAt: (row.created_at as string | null) ?? "",
          completedAt: (row.completed_at as string | null) ?? null,
          isHidden: false,
        };
        if (hubPinIsCompleted(pin)) pin.status = "completed";
        pins.push(pin);
      } catch (err) {
        errors.push(
          `stories:${String((row as { id?: string })?.id ?? "?")}: ${
            err instanceof Error ? err.message : "row skipped"
          }`,
        );
      }
    }
  }

  if (errors.length && pins.length === 0) {
    return noStore({ ok: false, error: errors.join(" · "), warnings, pins: [] }, { status: 500 });
  }

  pins.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return noStore({
    ok: true,
    pins,
    warnings: warnings.length ? warnings : undefined,
    partialErrors: errors.length ? errors : undefined,
  });
}
