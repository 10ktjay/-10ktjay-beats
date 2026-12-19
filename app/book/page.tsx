import type { Metadata } from "next";
import { BookStudio } from "@/components/book-studio";

export const metadata: Metadata = {
  title: "Book Me",
  description:
    "Book mixing & mastering or remote video editing, visualizers, and short-form clips with 10K UNDERGROUNDMIX.",
};

export default function BookPage() {
  return <BookStudio />;
}
