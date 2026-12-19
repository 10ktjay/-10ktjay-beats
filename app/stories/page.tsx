import type { Metadata } from "next";
import { StoriesView } from "@/components/stories-view";

export const metadata: Metadata = {
  title: "Stories",
  description: "Anonymous studio stories on the 10K UNDERGROUNDMIX map.",
};

export default function StoriesPage() {
  return <StoriesView />;
}
