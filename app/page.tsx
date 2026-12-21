import type { Metadata } from "next";
import { BookStudio } from "@/components/book-studio";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: { absolute: BRAND_NAME },
  description: `Book mixing & mastering or remote video editing, visualizers, and short-form clips with ${BRAND_NAME}.`,
};

/** Landing page = Book Me (Mixing / Video). Beats catalog lives at /beats. */
export default function Page() {
  return <BookStudio />;
}
