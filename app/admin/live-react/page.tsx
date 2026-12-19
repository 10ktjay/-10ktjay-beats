import type { Metadata } from "next";
import { LiveReactDesk } from "@/components/admin/live-react-desk";

export const metadata: Metadata = {
  title: "Live Reaction Desk",
  description: "Screen-share ready Listen & React desk for 10K UNDERGROUNDMIX.",
};

export default function LiveReactPage() {
  return <LiveReactDesk />;
}
