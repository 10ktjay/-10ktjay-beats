import type { Metadata } from "next";
import { AccountView } from "@/components/account-view";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Profile & Settings",
  description: `Edit display name, artist/DAW, notifications, and Free / Insider / VIP membership on ${BRAND_NAME}.`,
};

export default function AccountPage() {
  return <AccountView />;
}
