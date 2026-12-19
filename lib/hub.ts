import type { MapArtist } from "@/lib/types";
import { extractR2Key, resolvePlayableUrl } from "@/lib/r2";

export type HubKind = "reaction" | "qa" | "story";

export type HubTable = "reactions" | "qa_questions" | "anonymous_stories";

export function hubTableForKind(kind: HubKind): HubTable {
  if (kind === "reaction") return "reactions";
  if (kind === "qa") return "qa_questions";
  return "anonymous_stories";
}

export function parseHubKind(value: unknown): HubKind | null {
  if (value === "reaction" || value === "qa" || value === "story") return value;
  return null;
}

export type MediaAttachment = {
  type: "audio" | "video" | "image" | "link";
  url: string;
  r2_key?: string | null;
  mime?: string | null;
  name?: string | null;
};

export type HubPin = {
  id: string;
  kind: HubKind;
  title: string;
  body: string;
  authorName: string | null;
  locationText: string;
  lat: number | null;
  lng: number | null;
  topic?: string | null;
  handle?: string | null;
  media: MediaAttachment[];
  status: string;
  createdAt: string;
  completedAt?: string | null;
  isHidden?: boolean;
};

export function parseMediaAttachments(value: unknown): MediaAttachment[] {
  if (!Array.isArray(value)) return [];
  const out: MediaAttachment[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const type = row.type;
    const url = typeof row.url === "string" ? row.url : "";
    if (!url) continue;
    if (type !== "audio" && type !== "video" && type !== "image" && type !== "link") continue;
    out.push({
      type,
      url,
      r2_key: typeof row.r2_key === "string" ? row.r2_key : extractR2Key(url),
      mime: typeof row.mime === "string" ? row.mime : null,
      name: typeof row.name === "string" ? row.name : null,
    });
  }
  return dedupeMediaAttachments(out);
}

function mediaIdentity(item: MediaAttachment) {
  const key = item.r2_key || extractR2Key(item.url);
  if (key) return `key:${key}`;
  return `url:${item.url}`;
}

/** Keep one player per unique R2 key / URL. */
export function dedupeMediaAttachments(media: MediaAttachment[]): MediaAttachment[] {
  const seen = new Set<string>();
  const out: MediaAttachment[] = [];
  for (const item of media) {
    const id = mediaIdentity(item);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(item);
  }
  return out;
}

/** Merge reaction media_attachments with track_url without duplicating the same file. */
export function mergeReactionMedia(
  attachments: unknown,
  trackUrl?: string | null,
): MediaAttachment[] {
  const media = parseMediaAttachments(attachments);
  if (!trackUrl?.trim()) return media;

  const track = trackUrl.trim();
  const trackKey = extractR2Key(track);
  const already = media.some((item) => {
    if (item.url === track) return true;
    const itemKey = item.r2_key || extractR2Key(item.url);
    return Boolean(trackKey && itemKey && trackKey === itemKey);
  });
  if (already) return media;

  const isHttp = /^https?:\/\//i.test(track) && !track.startsWith("r2://");
  media.unshift({
    type: isHttp && !trackKey ? "link" : "audio",
    url: track,
    r2_key: trackKey,
    name: isHttp && !trackKey ? "Track link" : "Track",
  });
  return dedupeMediaAttachments(media);
}

/** Resolve r2:// keys / missing public URLs into playable http(s) URLs. */
export async function resolveMediaAttachments(media: MediaAttachment[]): Promise<MediaAttachment[]> {
  const resolved = await Promise.all(
    media.map(async (item) => {
      if (item.type === "link" && /^https?:\/\//i.test(item.url) && !item.url.startsWith("r2://")) {
        return item;
      }
      const url = await resolvePlayableUrl(item.url, item.r2_key);
      if (!url) return item;
      return { ...item, url };
    }),
  );
  return dedupeMediaAttachments(resolved);
}

export function hubPinIsCompleted(pin: HubPin) {
  const status = (pin.status ?? "").trim().toLowerCase();
  return Boolean(pin.completedAt) || status === "completed" || status.includes("complete");
}

export function hubPinToMapArtist(pin: HubPin): MapArtist | null {
  if (pin.lat == null || pin.lng == null) return null;
  const [city, ...rest] = pin.locationText.split(",").map((part) => part.trim());
  const completed = hubPinIsCompleted(pin);
  return {
    id: `${pin.kind}:${pin.id}`,
    name: pin.authorName || (pin.kind === "story" ? "Anonymous" : pin.title),
    city: city || "Unknown",
    region: rest.join(", ") || pin.kind,
    lat: pin.lat,
    lng: pin.lng,
    bio: pin.body.slice(0, 180),
    platform: "Instagram",
    handle: pin.handle || "@hub",
    track: pin.title,
    status: completed
      ? "Completed"
      : pin.kind === "reaction"
        ? "In Queue"
        : pin.kind === "qa"
          ? "Scheduled"
          : "Premiered",
  };
}

export function kindLabel(kind: HubKind) {
  if (kind === "reaction") return "Reaction";
  if (kind === "qa") return "Q&A";
  return "Story";
}
