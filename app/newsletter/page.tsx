import type { Metadata } from "next";
import { NewsletterLockForm } from "@/components/newsletter-lock-form";
import { StudioPhotoBackdrop } from "@/components/studio-photo-backdrop";
import { STUDIO_IMAGES } from "@/lib/studio-images";
import {
  NEWSLETTER_EYEBROW,
  NEWSLETTER_LOCK_HEADLINE,
  NEWSLETTER_LOCK_SUBCOPY,
} from "@/lib/newsletter-lock";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Newsletter",
  description: NEWSLETTER_LOCK_SUBCOPY,
  robots: { index: true, follow: true },
  openGraph: {
    title: `Newsletter · ${BRAND_NAME}`,
    description: NEWSLETTER_LOCK_HEADLINE,
  },
};

export default function NewsletterPage() {
  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-lg flex-col justify-center px-4 py-12 sm:py-16">
      <div className="studio-header-card panel-modal relative overflow-hidden rounded-2xl p-6 sm:p-8">
        <StudioPhotoBackdrop src={STUDIO_IMAGES.storyTimes} hoverZoom fadeOnScroll />
        <p className="text-xs font-semibold tracking-[0.18em] text-[#C81D48] uppercase">{NEWSLETTER_EYEBROW}</p>
        <h1 className="mt-3 font-display text-3xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
          {NEWSLETTER_LOCK_HEADLINE}
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#D1D5DB] sm:text-base sm:leading-7">{NEWSLETTER_LOCK_SUBCOPY}</p>
        <div className="mt-6">
          <NewsletterLockForm inputId="newsletter-page-email" />
        </div>
      </div>
    </div>
  );
}
