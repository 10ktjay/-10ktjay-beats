import type { Metadata } from "next";
import { VaultView } from "@/components/vault-view";

export const metadata: Metadata = {
  title: "Member Vault",
  description: "Locked preview of Insider and VIP downloads from 10KTJay Beats & Studio.",
};

export default function VaultPage() {
  return <VaultView />;
}
