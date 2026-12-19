import type { Metadata } from "next";
import { SubmissionsDesk } from "@/components/admin/submissions-desk";

export const metadata: Metadata = {
  title: "Live Submissions Desk",
  description: "Screen-share ready unified desk for reactions, Q&A, and stories.",
};

export default function LiveReactPage() {
  return <SubmissionsDesk streamSafe />;
}
