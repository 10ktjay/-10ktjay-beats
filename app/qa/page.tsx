import type { Metadata } from "next";
import { QaView } from "@/components/qa-view";

export const metadata: Metadata = {
  title: "Q&A",
  description: "Ask 10K UNDERGROUNDMIX about mixing, beats, and the industry.",
};

export default function QaPage() {
  return <QaView />;
}
