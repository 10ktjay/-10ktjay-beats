import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderPage } from "@/components/studio/order-page";
import { StudioBackdrop } from "@/components/studio/studio-backdrop";

export const metadata: Metadata = { title: "Your booking", robots: { index: false, follow: false }, referrer: "no-referrer" };

export const instant = false;

export default function BookingPage() {
  return (
    <StudioBackdrop>
      <Suspense fallback={<p className="mx-auto max-w-2xl px-4 py-16 text-sm text-[#CBD5E1]">Loading your booking…</p>}>
        <OrderPage />
      </Suspense>
    </StudioBackdrop>
  );
}
