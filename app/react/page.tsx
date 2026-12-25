import { CommunityHub } from "@/components/community-hub";
import { communityPageMetadata } from "@/lib/page-metadata";

export const metadata = communityPageMetadata({
  title: "Reactions",
  description:
    "Send a listen & react, ask a question, or share an anonymous story. Anyone can submit. Patreon members get first dibs.",
  path: "/react",
});

export default function ReactPage() {
  // Freshness comes from /api/hub/feed (connection + Cache-Control: no-store) and client fetch({ cache: "no-store" }).
  return <CommunityHub />;
}
