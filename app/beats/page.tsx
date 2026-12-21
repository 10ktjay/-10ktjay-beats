import type { Metadata } from "next";
import { BeatsCatalog } from "@/components/beats-catalog";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Beats",
  description: `Untagged type beats and leases from ${BRAND_NAME}. Compare Basic, Premium, and Exclusive tiers.`,
};

/** Beats Catalog: lease comparison, search/filters, cart. */
export default function BeatsPage() {
  return <BeatsCatalog />;
}
