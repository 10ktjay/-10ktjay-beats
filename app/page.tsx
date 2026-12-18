import type { Metadata } from "next";
import { BeatStore } from "@/components/beat-store";

export const metadata: Metadata = {
  title: { absolute: "10KTJay Beats & Studio" },
  description: "Buy type beats from 10KTJay. Filter by genre, mood, BPM, and key, then license in the cart.",
};

export default function Page() {
  return <BeatStore />;
}
