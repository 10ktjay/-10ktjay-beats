import type { PatreonTier } from "@/lib/types";

export const PATREON_URL = "https://www.patreon.com/cw/10KUnderground";
export const DISCORD_INVITE_URL = "https://discord.gg/cZxTJV4Vf";

export const PATREON_FREE_PARTICIPATION_NOTE =
  "You don't need a paid membership to join or participate — Patreon has a free option too. Everyone gets access to submit and hang out; paid members just get first dibs and priority voting.";

export const SITE_BOOKING_NOTE =
  "Beat leases, mixing/mastering, and video editing bookings stay on 10kundergroundmix.com.";

export const DISCORD_CHANNELS = [
  "#music-beats-and-samples",
  "#reaction-and-movie-picks",
  "#qa-and-story-times",
  "#anon-stories",
  "#ballot-picks",
] as const;

export const PATREON_TIERS: PatreonTier[] = [
  {
    id: "free",
    name: "Free",
    title: "Free — $0/month",
    price: 0,
    discordRole: "Open hangout",
    tagline: "Join for free — no membership required.",
    details:
      "Full access to join the community, hang out in Discord, watch public streams/drops, and submit beats, movies, TV shows, anime, reaction videos, Q&As, and anonymous stories. I still check free submissions too — paid members just get first dibs and help pick what hits the vote.",
    perks: [],
    cta: "Join Patreon Free",
  },
  {
    id: "vault-access",
    name: "Vault Access",
    price: 10,
    discordRole: "Vault Access",
    tagline:
      "Hangout tier. Private Discord, watch parties, early beat previews, early podcast episodes, movie/TV talk. Anyone can submit. Members get first dibs and help pick what hits the vote.",
    perks: [
      "Vault Access Discord role",
      "Early beat previews & podcast episodes",
      "Mixing & video editing notes",
      "Movie & TV reviews/reactions",
      "First dibs on beats, movies, reaction videos, Q&As & anon stories",
    ],
  },
  {
    id: "inner-circle",
    name: "Inner Circle",
    price: 20,
    best: true,
    discordRole: "Inner Circle",
    tagline:
      "Everything in Vault Access, plus the monthly WAV/loop stash on the 1st, full mix and edit breakdowns, uncut podcasts, and priority watch parties & Q&As.",
    perks: [
      "Everything in Vault Access",
      "Monthly WAV/loop stash (1st of each month)",
      "Full mixing & video editing breakdowns",
      "Uncut podcast episodes",
      "Priority watch parties & Q&As",
      "Post-show chat & feedback threads",
      "Podcast topics & movie/TV/reaction picks",
    ],
  },
  {
    id: "studio-vip",
    name: "Studio VIP",
    price: 60,
    limited: "Limited: 5–10 spots",
    discordRole: "Studio VIP",
    tagline:
      "Everything in Inner Circle, plus a monthly site discount code, top priority on submissions, one track critique a month, and first dibs on booking slots.",
    perks: [
      "Everything in Inner Circle",
      "Monthly 10kundergroundmix.com discount code",
      "Top priority for all submissions",
      "1 monthly track critique",
      "First dibs on booking slots",
    ],
  },
];
