import { CommunityHub } from "@/components/community-hub";
import { communityPageMetadata } from "@/lib/page-metadata";

export const metadata = communityPageMetadata({
  title: "Reactions",
  description:
    "Send a listen & react, ask a question, or share an anonymous story. Anyone can submit. You don't need a paid membership to join or participate — Patreon has a free option too.",
  path: "/reactions",
});

export default function ReactionsPage() {
  // Freshness comes from /api/hub/feed (connection + Cache-Control: no-store) and client fetch({ cache: "no-store" }).
  return <CommunityHub />;
}
