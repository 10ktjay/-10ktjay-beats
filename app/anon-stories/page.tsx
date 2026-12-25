import { AnonStoriesForm } from "@/components/anon-stories-form";
import { communityPageMetadata } from "@/lib/page-metadata";

export const metadata = communityPageMetadata({
  title: "Anonymous Stories",
  description:
    "Share a strictly anonymous story. No name field. Anyone can submit. You don't need a paid membership to join or participate — Patreon has a free option too.",
  path: "/anon-stories",
});

export default function AnonStoriesPage() {
  return <AnonStoriesForm />;
}
