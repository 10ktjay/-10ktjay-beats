import type { PodcastGroup, PublicPodcastCatalog } from "@/lib/podcast";

export const HOME_PODCAST_HREF = "/book?tab=podcast";

export type HomePodcast = {
  /** Lowest charged price across visible tiers. */
  from: number;
  summary: string;
  short: string;
  /** One row per bookable group for the comparison. */
  groups: HomePodcastGroup[];
  /** Footer line for the comparison. */
  rates: string;
};

export type HomePodcastGroup = {
  id: string;
  name: string;
  price: number;
  /** True when the group has more than one price. */
  from: boolean;
  summary: string;
};

const GROUP_ROWS: Record<PodcastGroup, { name: string; summary: string }> = {
  audio: { name: "Audio Cleanup & Mastering", summary: "Noise removal, leveling, and loudness mastering." },
  video: { name: "Video Editing Only", summary: "Cuts and audio sync from your footage." },
  bundle: { name: "Audio + Video Bundle", summary: "Audio cleanup and video editing together." },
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
  const rows = groups.map(({ id }) => {
    const inGroup = tiers.filter((tier) => tier.group === id);
    const prices = inGroup.map((tier) => tier.price);
    const price = Math.min(...prices);
    return {
      id: `podcast-${id}`,
      name: GROUP_ROWS[id].name,
      price,
      from: Math.max(...prices) > price,
      summary: GROUP_ROWS[id].summary,
    };
  });
  const longest = Math.max(0, ...tiers.map((tier) => tier.minutes || 0));
  return {
    from: Math.min(...tiers.map((tier) => tier.price)),
    summary: `${sentence}Flat rates by episode length.`,
    short: groups.length ? groups.map((group) => group.short).join(" · ") : "Flat rates per episode",
    groups: rows,
    rates: longest ? `Flat rates for episodes up to ${longest} min` : "Flat rates by episode length",
  };
}
