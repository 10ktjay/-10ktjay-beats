import type { PodcastGroup, PublicPodcastCatalog } from "@/lib/podcast";

export const HOME_PODCAST_HREF = "/book?tab=podcast";

export type HomePodcast = {
  /** Lowest charged price across visible tiers. */
  from: number;
  summary: string;
  short: string;
};

const GROUP_COPY: Array<{ id: PodcastGroup; long: string; short: string }> = [
  { id: "audio", long: "audio cleanup & mastering", short: "Audio" },
  { id: "video", long: "video editing from your footage", short: "Video" },
  { id: "bundle", long: "audio + video bundles", short: "Bundles" },
];

/** Homepage summary of the live Podcast Editing catalog. Null when nothing is bookable. */
export function homePodcast(catalog: PublicPodcastCatalog | null | undefined): HomePodcast | null {
  const tiers = (catalog?.tiers ?? []).filter((tier) => Number.isFinite(tier.price) && tier.price > 0);
  if (!tiers.length) return null;
  const groups = GROUP_COPY.filter((group) => tiers.some((tier) => tier.group === group.id));
  const parts = groups.map((group) => group.long);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")}${parts.length > 2 ? "," : ""} or ${parts[parts.length - 1]}` : (parts[0] ?? "");
  const sentence = list ? `${list[0].toUpperCase()}${list.slice(1)}. ` : "";
  return {
    from: Math.min(...tiers.map((tier) => tier.price)),
    summary: `${sentence}Flat rates by episode length.`,
    short: groups.length ? groups.map((group) => group.short).join(" · ") : "Flat rates per episode",
  };
}
