import type { Metadata } from "next";
import { ReactStudio } from "@/components/react-studio";

export const metadata: Metadata = {
  title: "Listen & React",
  description: "Send a song for a 10K UNDERGROUNDMIX listen and react, with a public map pin or private email feedback.",
};

export default function ReactPage() {
  return <ReactStudio />;
}
