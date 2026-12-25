import type { Metadata } from "next";
import { CommunityHub } from "@/components/community-hub";

export const metadata: Metadata = {
  title: "Reactions",
  description:
    "Send a listen & react, ask a question, or share an anonymous story. Anyone can submit. Patreon members get first dibs.",
};

export default function ReactPage() {
  // Freshness comes from /api/hub/feed (connection + Cache-Control: no-store) and client fetch({ cache: "no-store" }).
  return <CommunityHub />;
}
