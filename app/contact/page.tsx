import type { Metadata } from "next";
import { BrandLogo } from "@/components/brand-logo";
import { ContactEmailLink } from "@/components/studio/contact-email";
import { StudioHeaderShell } from "@/components/studio-photo-backdrop";
import { BRAND_NAME, BRAND_TAGLINE, SUPPORT_EMAIL } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Contact",
  description: `Reach ${BRAND_NAME} for beat licensing, mixing, reactions, and studio bookings. Support: ${SUPPORT_EMAIL}.`,
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <StudioHeaderShell src="/images/sections/contact.jpg">
      <BrandLogo
        variant="compact"
        href="/"
        className="w-[10rem] sm:w-[12rem]"
        imgClassName="object-contain object-left"
        priority
      />
      <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground">Contact</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-secondary">
        {BRAND_TAGLINE}. Use the form below or email{" "}
        <ContactEmailLink kind="support" className="text-gold hover:underline" />
        .
      </p>
      </StudioHeaderShell>
    </div>
  );
}
