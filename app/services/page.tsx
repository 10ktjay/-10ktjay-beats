import type { Metadata } from "next";
import { ServicesStudio } from "@/components/services-studio";

export const metadata: Metadata = {
  title: "Mixing & Mastering",
  description: "Stereo mastering, vocal mix, and full stem mix packages from 10KTJay Beats & Studio.",
};

export default function ServicesPage() {
  return <ServicesStudio />;
}
