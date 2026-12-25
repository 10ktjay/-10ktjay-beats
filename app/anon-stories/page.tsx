import { AnonStoriesForm } from "@/components/anon-stories-form";
import { communityPageMetadata } from "@/lib/page-metadata";

export const metadata = communityPageMetadata({
  title: "Anonymous Stories",
  description: "Share a strictly anonymous story. No name field. Anyone can submit. Patreon members get first dibs.",
  path: "/anon-stories",
});

export default function AnonStoriesPage() {
  return <AnonStoriesForm />;
}
