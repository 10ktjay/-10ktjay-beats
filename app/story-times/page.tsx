import { StoryTimesForm } from "@/components/story-times-form";
import { communityPageMetadata } from "@/lib/page-metadata";

export const metadata = communityPageMetadata({
  title: "Story Times",
  description:
    "Send a Story-Time topic or prompt. Name optional. Anyone can submit. You don't need a paid membership to join or participate — Patreon has a free option too.",
  path: "/story-times",
});

export default function StoryTimesPage() {
  return <StoryTimesForm />;
}
