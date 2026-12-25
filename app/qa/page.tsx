import { DirectQaForm } from "@/components/direct-qa-form";
import { communityPageMetadata } from "@/lib/page-metadata";

export const metadata = communityPageMetadata({
  title: "Q&A",
  description:
    "Ask a question for 10K. Name optional. Anyone can submit. You don't need a paid membership to join or participate — Patreon has a free option too.",
  path: "/qa",
});

export default function QaPage() {
  return <DirectQaForm />;
}
