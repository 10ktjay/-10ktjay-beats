import { createAdminClient } from "@/lib/supabase/admin";
import { createClientOrNull } from "@/utils/supabase/server";
import { parseMediaAttachments, type HubPin } from "@/lib/hub";

export async function GET(request: Request) {
  const filter = new URL(request.url).searchParams.get("filter") ?? "all";
  const client = (await createClientOrNull()) ?? createAdminClient();
  if (!client) return Response.json({ ok: true, pins: [] as HubPin[] });

  const pins: HubPin[] = [];

  if (filter === "all" || filter === "reactions") {
    const { data } = await client
      .from("reactions")
      .select(
        "id,artist_name,track_title,bio,location,location_text,lat,lng,social_handle,status,created_at,completed_at,media_attachments,consent_public,track_url",
      )
      .eq("consent_public", true)
      .order("created_at", { ascending: false })
      .limit(60);
    for (const row of data ?? []) {
      const media = parseMediaAttachments(row.media_attachments);
      if (row.track_url && !media.some((m) => m.url === row.track_url)) {
        const isHttp = /^https?:\/\//i.test(String(row.track_url));
        media.unshift({
          type: isHttp ? "link" : "audio",
          url: row.track_url,
          name: isHttp ? "Track link" : "Track",
        });
      }
      pins.push({
        id: row.id,
        kind: "reaction",
        title: row.track_title ?? "Untitled",
        body: row.bio ?? "",
        authorName: row.artist_name,
        locationText: row.location_text || row.location || "",
        lat: row.lat,
        lng: row.lng,
        handle: row.social_handle,
        media,
        status: row.status ?? "Queued",
        createdAt: row.created_at ?? "",
        completedAt: row.completed_at ?? null,
      });
    }
  }

  if (filter === "all" || filter === "qa") {
    const { data } = await client
      .from("qa_questions")
      .select(
        "id,author_name,topic,question,answer,status,created_at,completed_at,location_text,lat,lng,media_attachments,show_name",
      )
      .eq("status", "answered")
      .order("created_at", { ascending: false })
      .limit(60);
    for (const row of data ?? []) {
      pins.push({
        id: row.id,
        kind: "qa",
        title: row.topic ?? "Q&A",
        body: `${row.question}${row.answer ? `\n\n${row.answer}` : ""}`,
        authorName: row.show_name === false ? null : row.author_name,
        locationText: row.location_text ?? "",
        lat: row.lat,
        lng: row.lng,
        topic: row.topic,
        media: parseMediaAttachments(row.media_attachments),
        status: row.status ?? "answered",
        createdAt: row.created_at ?? "",
        completedAt: row.completed_at ?? null,
      });
    }
  }

  if (filter === "all" || filter === "stories") {
    const { data } = await client
      .from("anonymous_stories")
      .select(
        "id,story_text,location_text,lat,lng,author_name,show_name,status,created_at,completed_at,media_attachments,topic",
      )
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(60);
    for (const row of data ?? []) {
      pins.push({
        id: row.id,
        kind: "story",
        title: row.topic || "Story",
        body: row.story_text ?? "",
        authorName: row.show_name ? row.author_name : null,
        locationText: row.location_text ?? "",
        lat: row.lat,
        lng: row.lng,
        topic: row.topic,
        media: parseMediaAttachments(row.media_attachments),
        status: row.status ?? "approved",
        createdAt: row.created_at ?? "",
        completedAt: row.completed_at ?? null,
      });
    }
  }

  pins.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return Response.json({ ok: true, pins });
}
