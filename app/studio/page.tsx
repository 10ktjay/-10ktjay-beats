import type { Metadata } from "next";
import { Suspense } from "react";
import { StudioDashboard } from "@/components/studio-dashboard";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Your studio",
  description: `Library, orders, submissions, and activity history for ${BRAND_NAME}.`,
};

export default function StudioPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-16 text-sm text-muted">Loading studio…</div>}>
      <StudioDashboard />
    </Suspense>
  );
}
