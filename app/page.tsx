import type { Metadata } from "next";
import { HomeStore } from "@/components/home-store";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: { absolute: BRAND_NAME },
  description: `Untagged type beats, mixing, and Listen & React from ${BRAND_NAME}.`,
};

/** Full homepage (hero, services, packs, FAQ). Beats catalog → /beats. Book Me → /book. */
export default function Page() {
  return <HomeStore />;
}
