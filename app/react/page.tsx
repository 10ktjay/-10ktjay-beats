import type { Metadata } from "next";
import { CommunityHub } from "@/components/community-hub";

export const metadata: Metadata = {
  title: "React · Q&A · Stories",
  description:
    "Unified community hub for listen & react submissions, Q&A, and anonymous stories — with map pins, audio, video, photos, and links.",
};

export default function ReactPage() {
  return <CommunityHub />;
}
