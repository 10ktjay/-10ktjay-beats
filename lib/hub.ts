import type { MapArtist } from "@/lib/types";

export type HubKind = "reaction" | "qa" | "story";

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
      r2_key: typeof row.r2_key === "string" ? row.r2_key : null,
      mime: typeof row.mime === "string" ? row.mime : null,
      name: typeof row.name === "string" ? row.name : null,
    });
  }
  return out;
}

export function hubPinToMapArtist(pin: HubPin): MapArtist | null {
  if (pin.lat == null || pin.lng == null) return null;
  const [city, ...rest] = pin.locationText.split(",").map((part) => part.trim());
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
    status: pin.kind === "reaction" ? "In Queue" : pin.kind === "qa" ? "Scheduled" : "Premiered",
  };
}

export function kindLabel(kind: HubKind) {
  if (kind === "reaction") return "Reaction";
  if (kind === "qa") return "Q&A";
  return "Story";
}
