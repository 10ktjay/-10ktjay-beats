import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";

export const metadata: Metadata = {
  title: "Admin",
  description: "10K UNDERGROUNDMIX admin control room.",
};

export default function AdminPage() {
  return <AdminShell />;
}
