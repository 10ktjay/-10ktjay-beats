import type { Metadata } from "next";
import { HomeStore } from "@/components/home-store";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Beats",
  description: `Untagged type beats and leases from ${BRAND_NAME}. Compare Basic, Premium, and Exclusive tiers.`,
};

/** Beats catalog + lease comparison (moved off `/` so Book Me is the homepage). */
export default function BeatsPage() {
  return <HomeStore />;
}
