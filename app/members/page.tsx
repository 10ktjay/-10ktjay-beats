import type { Metadata } from "next";
import { MembersView } from "@/components/members-view";

export const metadata: Metadata = {
  title: "Community",
  description:
    "Join 10K Underground on Patreon for free, or pick Vault Access, Inner Circle, or Studio VIP. Beat leases and studio bookings stay on 10kundergroundmix.com.",
};

export default function MembersPage() {
  return <MembersView />;
}
