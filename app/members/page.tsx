import type { Metadata } from "next";
import { MembersView } from "@/components/members-view";

export const metadata: Metadata = {
  title: "Members",
  description: "Insider and VIP memberships for 10KTJay Beats & Studio, including Discord roles.",
};

export default function MembersPage() {
  return <MembersView />;
}
