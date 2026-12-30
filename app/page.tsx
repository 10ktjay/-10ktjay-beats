import type { Metadata } from "next";
import { HomeStore } from "@/components/home-store";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: { absolute: BRAND_NAME },
  description: `Video editing from $225, beat leases, mixing, podcast editing, and Listen & React from ${BRAND_NAME}.`,
};

/** Full homepage (hero, features, carousel, pricing, packs, FAQ, CTA). Beats catalog → /beats. Book Me → /book. */
export default function Page() {
  return <HomeStore />;
}
