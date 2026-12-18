import type { Metadata } from "next";
import { MembersView } from "@/components/members-view";

export const metadata: Metadata = {
  title: "Members",
  description: "Free, Insider, and VIP memberships for 10K UNDERGROUNDMIX — studio tracking, Discord roles, and vault access.",
};

export default function MembersPage() {
  return <MembersView />;
}
