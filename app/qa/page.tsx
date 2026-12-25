import { DirectQaForm } from "@/components/direct-qa-form";
import { communityPageMetadata } from "@/lib/page-metadata";

export const metadata = communityPageMetadata({
  title: "Q&A",
  description: "Ask a question for 10K. Name optional. Anyone can submit. Patreon members get first dibs.",
  path: "/qa",
});

export default function QaPage() {
  return <DirectQaForm />;
}
