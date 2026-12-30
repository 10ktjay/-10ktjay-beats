import type { Metadata } from "next";
import { BookingsHub } from "@/components/studio/bookings-hub";
import { StudioBackdrop } from "@/components/studio/studio-backdrop";

export const metadata: Metadata = { title: "My bookings", robots: { index: false, follow: false } };

export default function BookingsPage() {
  return (
    <StudioBackdrop>
      <BookingsHub />
    </StudioBackdrop>
  );
}
